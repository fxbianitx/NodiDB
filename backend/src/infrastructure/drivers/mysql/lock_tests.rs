//! El candado de solo lectura no se quita desde el SQL. Contra el MySQL de `docker/compose.yaml` (base «tienda»):
//! `cargo test -- --ignored drivers::mysql::lock_tests`.

use tokio_util::sync::CancellationToken;

use super::tests::{cfg, run, Counter};
use super::MySqlDriver;
use crate::modules::shared::ports::{DbDriver, DbSession};

const TABLE: &str = "nodidb_candado";

async fn rows(s: &dyn DbSession) -> serde_json::Value {
    let r = s.run(&run(&format!("select count(*) from {TABLE}"), None), CancellationToken::new()).await.unwrap();
    r[0].rows[0][0].clone()
}

async fn stream_err(s: &dyn DbSession, sql: &str) -> String {
    let mut sink = Counter { rows: 0, columns: 0, cancel: None };
    let err = s.stream("tienda", sql, CancellationToken::new(), &mut sink).await.err().unwrap_or_else(|| panic!("debió fallar: {sql}"));
    err.code.unwrap_or_default()
}

#[tokio::test]
#[ignore]
async fn exportar_y_agentes_no_escriben_aunque_el_sql_lo_intente() {
    let s = MySqlDriver.open(cfg()).await.unwrap();
    for sql in [format!("drop table if exists {TABLE}"), format!("create table {TABLE} (id int)"), format!("insert into {TABLE} values (1)")] {
        s.run(&run(&sql, None), CancellationToken::new()).await.unwrap();
    }
    // Varias sentencias: el servidor no prepara ninguna (1064), tampoco con `--x`, que en MySQL no es comentario.
    for sql in [
        format!("commit; delete from {TABLE}; select 1"),
        format!("select 1--1; delete from {TABLE}"),
        format!("select 1 /*! ; delete from {TABLE} */"),
    ] {
        assert_eq!(stream_err(s.as_ref(), &sql).await, "1064", "{sql}");
    }
    // Lo que no devuelve filas no llega a ejecutarse.
    for sql in [format!("delete from {TABLE}"), "create table nodidb_candado_2 (a int)".to_string(), "commit".to_string()] {
        assert_eq!(stream_err(s.as_ref(), &sql).await, "VALIDATION", "{sql}");
    }
    assert_eq!(rows(s.as_ref()).await, serde_json::json!(1));
    let req = run("select count(*) from information_schema.tables where table_name = 'nodidb_candado_2'", None);
    let none = s.run(&req, CancellationToken::new()).await.unwrap();
    assert_eq!(none[0].rows[0][0], serde_json::json!(0));
    // Una consulta normal sigue funcionando (protocolo binario).
    let mut sink = Counter { rows: 0, columns: 0, cancel: None };
    assert_eq!(s.stream("tienda", &format!("select id, now() from {TABLE}"), CancellationToken::new(), &mut sink).await.unwrap(), 1);
    s.run(&run(&format!("drop table {TABLE}"), None), CancellationToken::new()).await.unwrap();
}

#[tokio::test]
#[ignore]
async fn el_editor_en_solo_lectura_no_deja_quitar_el_candado() {
    let rw = MySqlDriver.open(cfg()).await.unwrap();
    for sql in [format!("drop table if exists {TABLE}"), format!("create table {TABLE} (id int)"), format!("insert into {TABLE} values (1)")] {
        rw.run(&run(&sql, None), CancellationToken::new()).await.unwrap();
    }
    let mut ro_cfg = cfg();
    ro_cfg.read_only = true;
    let ro = MySqlDriver.open(ro_cfg).await.unwrap();
    for script in [
        format!("set session transaction read write; delete from {TABLE}"),
        format!("set @@session.transaction_read_only = 0; delete from {TABLE}"),
        format!("commit; delete from {TABLE}"),
        format!("start transaction read write; delete from {TABLE}"),
        format!("select 1--1; delete from {TABLE}"),
        "create table nodidb_candado_2 (a int)".to_string(),
    ] {
        assert!(ro.run(&run(&script, None), CancellationToken::new()).await.is_err(), "{script}");
    }
    // Quitarlo en una ejecución tampoco sirve para la siguiente.
    ro.run(&run("set session transaction read write", None), CancellationToken::new()).await.unwrap();
    let err = ro.run(&run(&format!("delete from {TABLE}"), None), CancellationToken::new()).await.err().unwrap();
    assert_eq!(err.code.as_deref(), Some("1792"), "{}", err.message);
    assert_eq!(rows(rw.as_ref()).await, serde_json::json!(1));
    // Leer sigue funcionando, también varias sentencias y SET inofensivos.
    let ok = ro.run(&run(&format!("set @x = 1; select @x, count(*) from {TABLE}"), None), CancellationToken::new()).await.unwrap();
    assert_eq!(ok.len(), 2);
    rw.run(&run(&format!("drop table {TABLE}"), None), CancellationToken::new()).await.unwrap();
}
