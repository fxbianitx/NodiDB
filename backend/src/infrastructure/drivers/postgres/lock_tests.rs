//! El candado de solo lectura no se quita desde el SQL. Contra el PostgreSQL de `docker/compose.yaml` (base «tienda»):
//! `cargo test -- --ignored drivers::postgres::lock_tests`.

use tokio_util::sync::CancellationToken;

use super::tests::{cfg, run};
use super::PostgresDriver;
use crate::modules::query::dtos::TableDataRequest;
use crate::modules::query::totals::testing::total;
use crate::modules::shared::ports::DbDriver;

const TABLE: &str = "nodidb_candado";

#[tokio::test]
#[ignore]
async fn el_editor_en_solo_lectura_no_deja_quitar_el_candado() {
    let rw = PostgresDriver.open(cfg()).await.unwrap();
    for sql in [format!("drop table if exists {TABLE}"), format!("create table {TABLE} (id int)"), format!("insert into {TABLE} values (1)")] {
        rw.run(&run(&sql, None), CancellationToken::new()).await.unwrap();
    }
    let mut ro_cfg = cfg();
    ro_cfg.read_only = true;
    let ro = PostgresDriver.open(ro_cfg).await.unwrap();
    for script in [
        format!("set default_transaction_read_only = off; delete from {TABLE}"),
        format!("set session characteristics as transaction read write; delete from {TABLE}"),
        format!("begin read write; delete from {TABLE}; commit"),
        format!("commit; delete from {TABLE}"),
        format!("select set_config('default_transaction_read_only', 'off', false); delete from {TABLE}"),
        format!("with d as (delete from {TABLE} returning *) select * from d"),
    ] {
        let err = ro.run(&run(&script, None), CancellationToken::new()).await.err().unwrap_or_else(|| panic!("debió fallar: {script}"));
        assert_eq!(err.code.as_deref(), Some("25006"), "{script}: {}", err.message);
    }
    // Quitarlo en una ejecución tampoco sirve para la siguiente (mismo pool de conexiones).
    ro.run(&run("set default_transaction_read_only = off", None), CancellationToken::new()).await.unwrap();
    let err = ro.run(&run(&format!("delete from {TABLE}"), None), CancellationToken::new()).await.err().unwrap();
    assert_eq!(err.code.as_deref(), Some("25006"), "{}", err.message);

    let count = rw.run(&run(&format!("select count(*)::int from {TABLE}"), None), CancellationToken::new()).await.unwrap();
    assert_eq!(count[0].rows[0][0], serde_json::json!(1));
    // Leer sigue funcionando, también con SET inofensivos.
    let ok = ro.run(&run(&format!("set search_path = public; select count(*) from {TABLE}"), None), CancellationToken::new()).await.unwrap();
    assert_eq!(ok.len(), 2);
    rw.run(&run(&format!("drop table {TABLE}"), None), CancellationToken::new()).await.unwrap();
}

#[tokio::test]
#[ignore]
async fn el_visor_de_tabla_nunca_escribe() {
    const T: &str = "nodidb_visor";
    let rw = PostgresDriver.open(cfg()).await.unwrap();
    for sql in [
        format!("drop table if exists {T}"),
        format!("create table {T} (id int primary key)"),
        format!("insert into {T} values (1), (2)"),
        format!("create or replace function {T}_borra() returns boolean language plpgsql volatile as $$ begin delete from {T}; return true; end $$"),
    ] {
        rw.run(&run(&sql, None), CancellationToken::new()).await.unwrap();
    }
    let mut ro_cfg = cfg();
    ro_cfg.read_only = true;
    let ro = PostgresDriver.open(ro_cfg).await.unwrap();
    let filter = |raw: &str| TableDataRequest {
        database: String::new(),
        schema: "public".into(),
        table: T.into(),
        filters: Vec::new(),
        raw_where: Some(raw.into()),
        order_by: None,
        limit: 10,
        offset: 0,
    };
    // Una función que escribe, también tras apagar el candado de la sesión y en una conexión que sí escribe:
    // el filtro puede venir de un agente de IA.
    for s in [&ro, &rw] {
        let off = "set_config('default_transaction_read_only', 'off', false) is not null";
        let _ = s.table_data(&filter(off), CancellationToken::new()).await;
        for raw in [format!("{T}_borra()"), format!("set_config('transaction_read_only', 'off', false) is not null and {T}_borra()")] {
            let r = s.table_data(&filter(&raw), CancellationToken::new()).await;
            let left = rw.run(&run(&format!("select count(*)::int from {T}"), None), CancellationToken::new()).await.unwrap();
            assert_eq!(left[0].rows[0][0], serde_json::json!(2), "borró: {raw}");
            assert!(r.is_err(), "debió fallar: {raw}");
        }
        let err = s.table_data(&filter(&format!("{T}_borra()")), CancellationToken::new()).await.err().unwrap();
        assert_eq!(err.code.as_deref(), Some("25006"), "{}", err.message);
        // Filtrar sigue funcionando después del error, con la misma conexión del pool.
        let page = s.table_data(&filter("id > 1"), CancellationToken::new()).await.unwrap();
        assert_eq!((page.result.rows.len(), total(&**s, &filter("id > 1")).await), (1, 1));
    }
    // La conexión que escribe sigue escribiendo: la transacción de lectura era solo del visor.
    rw.run(&run(&format!("drop function {T}_borra(); drop table {T}"), None), CancellationToken::new()).await.unwrap();
}

/// El visor de tabla solo lee, también en una conexión de lectura y escritura: una condición libre (la que manda un
/// agente de IA con `open_table`) que llama a funciones con efectos falla y no cambia nada.
#[tokio::test]
#[ignore]
async fn el_filtro_libre_del_visor_no_escribe() {
    let rw = PostgresDriver.open(cfg()).await.unwrap();
    let last = "select last_value from orders_id_seq";
    let before = rw.run(&run(last, None), CancellationToken::new()).await.unwrap()[0].rows[0][0].clone();
    let req = TableDataRequest {
        database: String::new(),
        schema: "public".into(),
        table: "orders".into(),
        filters: Vec::new(),
        raw_where: Some("nextval('orders_id_seq') > 0".into()),
        order_by: None,
        limit: 10,
        offset: 0,
    };
    let err = rw.table_data(&req, CancellationToken::new()).await.expect_err("debió fallar");
    assert_eq!(err.code.as_deref(), Some("25006"), "{}", err.message);
    let after = rw.run(&run(last, None), CancellationToken::new()).await.unwrap()[0].rows[0][0].clone();
    assert_eq!(before, after);
    // Leer con condición libre sigue funcionando, y la conexión vuelve al pool sin transacción abierta.
    let ok = rw.table_data(&TableDataRequest { raw_where: Some("id % 2 = 0".into()), ..req }, CancellationToken::new()).await.unwrap();
    assert_eq!(ok.result.rows.len(), 10);
    rw.run(&run("create temp table nodidb_tras_visor (id int)", None), CancellationToken::new()).await.unwrap();
}
