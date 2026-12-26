//! Contra el TiDB del grupo `nodidb-motores` (contenedor `tidb-global`, 4000, usuario `root` sin contraseña).
//! `docker compose -f docker/motores/compose.yaml up -d tidb` y `cargo test -- --ignored drivers::tidb`.

use serde_json::{json, Value};
use tokio_util::sync::CancellationToken;

use super::TidbDriver;
use crate::modules::query::dtos::{ColumnMeta, RunQueryRequest};
use crate::modules::query::totals::testing::stops;
use crate::modules::shared::errors::AppError;
use crate::modules::shared::ports::{ConnectConfig, DbDriver, DbSession, RowSink, SslSettings};

fn cfg(read_only: bool) -> ConnectConfig {
    ConnectConfig {
        engine: "tidb".into(),
        host: "127.0.0.1".into(),
        port: 4000,
        database: "test".into(),
        user: "root".into(),
        auth_method: "password".into(),
        ssl: SslSettings { mode: "disabled".into(), ..Default::default() },
        read_only,
        ..Default::default()
    }
}

fn run(sql: &str) -> RunQueryRequest {
    RunQueryRequest { database: String::new(), sql: sql.into(), limit: None, offset: 0, timeout_sec: None }
}

async fn exec(s: &dyn DbSession, sql: &str) -> Result<Vec<crate::modules::query::dtos::QueryResult>, AppError> {
    s.run(&run(sql), CancellationToken::new()).await
}

#[derive(Default)]
struct Sink(usize);

impl RowSink for Sink {
    fn columns(&mut self, _: &[ColumnMeta]) -> Result<(), AppError> {
        Ok(())
    }
    fn rows(&mut self, rows: Vec<Vec<Value>>) -> Result<(), AppError> {
        self.0 += rows.len();
        Ok(())
    }
}

#[tokio::test]
#[ignore]
async fn explora_ejecuta_y_respeta_solo_lectura() {
    assert!(TidbDriver.test(&cfg(false)).await.unwrap().version.contains("TiDB"));
    let rw = TidbDriver.open(cfg(false)).await.unwrap();
    exec(
        rw.as_ref(),
        "drop table if exists nodidb_x; drop table if exists nodidb_orders; drop table if exists nodidb_customers;
         create table nodidb_customers (id int primary key, name varchar(50));
         create table nodidb_orders (id int primary key, customer_id int not null, total decimal(10,2),
                                     foreign key (customer_id) references nodidb_customers(id));
         insert into nodidb_customers values (1, 'a'), (2, 'b');
         insert into nodidb_orders values (1, 1, 0.50), (2, 1, 1.00), (3, 2, 1.50)",
    )
    .await
    .unwrap();

    assert!(rw.list_tables("test", "test").await.unwrap().iter().any(|t| t.name == "nodidb_orders"));
    let d = rw.table_details("test", "test", "nodidb_orders").await.unwrap();
    assert!(d.columns[0].is_primary_key);
    let r = exec(rw.as_ref(), "select id, total from nodidb_orders order by id").await.unwrap();
    assert_eq!(r[0].rows.len(), 3);

    let ro = TidbDriver.open(cfg(true)).await.unwrap();
    for sql in [
        "delete from nodidb_orders",
        "set session transaction read write; delete from nodidb_orders",
        "commit; delete from nodidb_orders",
        "start transaction read write; delete from nodidb_orders",
        "create table nodidb_x (a int)",
        "explain analyze delete from nodidb_orders",
        "select * from nodidb_orders into outfile '/tmp/nodidb_fuga.csv'",
        "drop table nodidb_orders",
    ] {
        assert!(exec(ro.as_ref(), sql).await.is_err(), "debería fallar: {sql}");
    }
    // Comprobado en el servidor: nada cambió. Y leer sigue funcionando (SELECT, SHOW, DESC, EXPLAIN).
    let tables = exec(rw.as_ref(), "select table_name from information_schema.tables where table_schema = 'test' and table_name like 'nodidb%' order by 1").await.unwrap();
    assert_eq!(tables[0].rows, vec![vec![json!("nodidb_customers")], vec![json!("nodidb_orders")]]);
    let ok = exec(ro.as_ref(), "select count(*) from nodidb_orders; show tables; desc nodidb_orders; explain select * from nodidb_orders").await.unwrap();
    assert_eq!((ok.len(), ok[0].rows[0][0].clone()), (4, json!(3)));

    let mut sink = Sink::default();
    rw.stream("test", "select * from nodidb_orders", CancellationToken::new(), &mut sink).await.unwrap();
    assert_eq!(sink.0, 3);
    for bad in ["delete from nodidb_orders", "commit; delete from nodidb_orders; select 1", "select 1; delete from nodidb_orders"] {
        assert!(rw.stream("test", bad, CancellationToken::new(), &mut Sink::default()).await.is_err(), "debería rechazar: {bad}");
    }
    assert_eq!(exec(rw.as_ref(), "select count(*) from nodidb_orders").await.unwrap()[0].rows[0][0], json!(3));
}

/// Una transacción que el script deja abierta se deshace y se avisa (ver `drivers::tx_tests`).
#[tokio::test]
#[ignore]
async fn transaccion_abierta_se_deshace_y_avisa() {
    let (a, b) = (TidbDriver.open(cfg(false)).await.unwrap(), TidbDriver.open(cfg(false)).await.unwrap());
    crate::infrastructure::drivers::tx_tests::check(a, b, "begin").await;
}

/// Aviso de consulta pesada y edición de filas, con el servidor de verdad (TiDB explica los planes a su manera).
#[tokio::test]
#[ignore]
async fn estima_recorridos_y_edita_filas() {
    use crate::modules::editing::dtos::UpdateRowsRequest;
    let s = TidbDriver.open(cfg(false)).await.unwrap();
    exec(
        s.as_ref(),
        "drop table if exists nodidb_scan; create table nodidb_scan (id int primary key, v varchar(20));
         insert into nodidb_scan values (1, 'a'), (2, 'b'), (3, 'ñ'); analyze table nodidb_scan",
    )
    .await
    .unwrap();
    let e = s.estimate("test", "select * from nodidb_scan where v like '%x%'").await.unwrap().unwrap();
    assert_eq!((e.full_scans.len(), e.full_scans[0].table.as_str(), e.scanned_rows), (1, "nodidb_scan", 3.0));
    assert!(s.estimate("test", "select * from nodidb_scan where id = 2").await.unwrap().unwrap().full_scans.is_empty());

    let req: UpdateRowsRequest = serde_json::from_value(json!({
        "database": "test", "schema": "test", "table": "nodidb_scan", "dryRun": false,
        "rows": [{ "key": { "id": 2 }, "original": { "v": "b" }, "changes": { "v": "cambiada" } }],
        "inserts": [], "deletes": []
    }))
    .unwrap();
    s.update_rows(&req).await.unwrap();
    let r = exec(s.as_ref(), "select v from nodidb_scan order by id").await.unwrap();
    assert_eq!(r[0].rows, vec![vec![json!("a")], vec![json!("cambiada")], vec![json!("ñ")]]);
    exec(s.as_ref(), "drop table nodidb_scan").await.unwrap();
}

/// Exportar a SQL y volver a cargarlo deja las mismas filas.
#[tokio::test]
#[ignore]
async fn el_sql_exportado_se_puede_volver_a_cargar() {
    crate::modules::export::testing::mysql_family(TidbDriver.open(cfg(false)).await.unwrap()).await;
}

/// Lo que el visor deja de necesitar no sigue corriendo en el servidor.
#[tokio::test]
#[ignore]
async fn el_visor_para_en_el_servidor() {
    let s = TidbDriver.open(cfg(false)).await.unwrap();
    exec(&*s, "create table if not exists nodidb_lenta (id int primary key)").await.unwrap();
    exec(&*s, "insert ignore into nodidb_lenta with recursive n(i) as (select 1 union all select i + 1 from n where i < 900) select i from n").await.unwrap();
    let running = "select count(*) from information_schema.processlist where info like '%sleep(0.011)%' and id <> connection_id()";
    stops(s.clone(), "", "test", "nodidb_lenta", "sleep(0.011) = 0", running).await;
    exec(&*s, "drop table nodidb_lenta").await.unwrap();
}
