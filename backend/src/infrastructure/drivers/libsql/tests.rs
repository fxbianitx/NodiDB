//! Contra el sqld del grupo `nodidb-motores` (contenedor `libsql-global`, http://127.0.0.1:8087, sin token).
//! `docker compose -f docker/motores/compose.yaml up -d libsql` y `cargo test -- --ignored drivers::libsql`.

use std::sync::Arc;

use serde_json::{json, Value};
use tokio_util::sync::CancellationToken;

use super::{base_url, LibSqlDriver};
use crate::modules::explorer::dtos::TableKind;
use crate::modules::query::dtos::{ColumnMeta, OrderBy, QueryResult, RunQueryRequest, TableDataRequest, TableFilter};
use crate::modules::query::totals::testing::total;
use crate::modules::shared::errors::AppError;
use crate::modules::shared::ports::{ConnectConfig, DbDriver, DbSession, RowSink};

/// Todos los tests rehacen las mismas tablas: de uno en uno.
static LOCK: tokio::sync::Mutex<()> = tokio::sync::Mutex::const_new(());

fn cfg(read_only: bool) -> ConnectConfig {
    ConnectConfig { engine: "libsql".into(), host: "http://127.0.0.1:8087".into(), auth_method: "none".into(), read_only, ..Default::default() }
}

fn run(sql: &str, limit: Option<u64>) -> RunQueryRequest {
    RunQueryRequest { database: String::new(), sql: sql.into(), limit, offset: 0, timeout_sec: None }
}

async fn exec(s: &dyn DbSession, sql: &str) -> Result<Vec<QueryResult>, AppError> {
    s.run(&run(sql, None), CancellationToken::new()).await
}

async fn setup() -> (Arc<dyn DbSession>, tokio::sync::MutexGuard<'static, ()>) {
    let guard = LOCK.lock().await;
    let s = LibSqlDriver.open(cfg(false)).await.unwrap();
    exec(
        s.as_ref(),
        "DROP VIEW IF EXISTS big_orders; DROP TABLE IF EXISTS orders; DROP TABLE IF EXISTS customers;
         CREATE TABLE customers (id INTEGER PRIMARY KEY, email TEXT NOT NULL UNIQUE, name TEXT);
         CREATE TABLE orders (id INTEGER PRIMARY KEY, customer_id INTEGER NOT NULL REFERENCES customers(id), total NUMERIC(10,2), note BLOB);
         CREATE INDEX orders_customer_idx ON orders(customer_id);
         CREATE VIEW big_orders AS SELECT * FROM orders WHERE total > 100;
         WITH RECURSIVE n(i) AS (SELECT 1 UNION ALL SELECT i + 1 FROM n WHERE i < 300)
         INSERT INTO customers (email, name) SELECT 'c' || i || '@x.com', 'Cliente ' || i FROM n;
         WITH RECURSIVE n(i) AS (SELECT 1 UNION ALL SELECT i + 1 FROM n WHERE i < 1000)
         INSERT INTO orders (customer_id, total, note) SELECT 1 + i % 300, i * 0.5, x'00ff' FROM n;",
    )
    .await
    .unwrap();
    (s, guard)
}

async fn orders_count(s: &dyn DbSession) -> Value {
    exec(s, "SELECT count(*) FROM orders").await.unwrap()[0].rows[0][0].clone()
}

#[derive(Default)]
struct Collect {
    columns: Vec<ColumnMeta>,
    rows: Vec<Vec<Value>>,
}

impl RowSink for Collect {
    fn columns(&mut self, columns: &[ColumnMeta]) -> Result<(), AppError> {
        self.columns = columns.to_vec();
        Ok(())
    }
    fn rows(&mut self, rows: Vec<Vec<Value>>) -> Result<(), AppError> {
        self.rows.extend(rows);
        Ok(())
    }
}

#[test]
fn urls() {
    assert_eq!(base_url("libsql://mi-base.turso.io").unwrap().as_str(), "https://mi-base.turso.io/");
    assert_eq!(base_url("localhost:8080").unwrap().as_str(), "http://localhost:8080/");
    assert!(base_url("ftp://x").is_err());
}

#[tokio::test]
#[ignore]
async fn explora_y_ejecuta() {
    let (s, _guard) = setup().await;
    assert!(LibSqlDriver.test(&cfg(true)).await.unwrap().version.starts_with("libSQL (SQLite 3."));
    assert_eq!(s.list_schemas("").await.unwrap()[0].name, "main");
    let tables = s.list_tables("", "main").await.unwrap();
    assert_eq!(tables.iter().map(|t| t.name.as_str()).collect::<Vec<_>>(), vec!["big_orders", "customers", "orders"]);
    assert_eq!((tables[0].kind, tables[2].estimated_rows), (TableKind::View, 1000));
    let d = s.table_details("", "main", "orders").await.unwrap();
    let fk = d.columns.iter().find(|c| c.name == "customer_id").unwrap().foreign_key.clone().unwrap();
    assert_eq!((fk.table.as_str(), fk.column.as_str()), ("customers", "id"));
    assert!(d.indexes.iter().any(|i| i.name == "orders_customer_idx" && i.columns == ["customer_id"]));
    assert_eq!(s.table_details("", "main", "customers").await.unwrap().relations_in[0].from_table, "main.orders");
    assert!(s.table_ddl("", "main", "orders").await.unwrap().contains("CREATE INDEX orders_customer_idx"));

    let r = s.run(&run("SELECT id, total, note FROM orders ORDER BY id", Some(5)), CancellationToken::new()).await.unwrap();
    assert!(r[0].truncated);
    assert_eq!(r[0].rows[0], vec![json!(1), json!(0.5), json!("(binario 2 B)")]);
    // Un script con transacción va entero en el mismo stream.
    let r = exec(s.as_ref(), "BEGIN; UPDATE customers SET name = 'x' WHERE id <= 3; COMMIT; SELECT count(*) FROM customers WHERE name = 'x'").await.unwrap();
    assert_eq!((r[1].rows_affected, r[3].rows[0][0].clone()), (Some(3), json!(3)));
    let e = exec(s.as_ref(), "SELECT * FROM nope").await.unwrap_err();
    assert_eq!(e.db.unwrap().table.as_deref(), Some("nope"));
}

#[tokio::test]
#[ignore]
async fn solo_lectura_comprobada_antes_de_ejecutar() {
    let (rw, _guard) = setup().await;
    let s = LibSqlDriver.open(cfg(true)).await.unwrap();
    for sql in [
        "INSERT INTO customers (email) VALUES ('nuevo')",
        "BEGIN; DELETE FROM orders; COMMIT",
        "DROP TABLE orders",
        "UPDATE orders SET total = 0",
        "PRAGMA journal_mode = DELETE",
        "VACUUM INTO 'fuga.db'",
        "ATTACH 'otra.db' AS otra",
    ] {
        assert!(exec(s.as_ref(), sql).await.is_err(), "debería fallar: {sql}");
    }
    assert_eq!(exec(s.as_ref(), "SELECT count(*) FROM customers").await.unwrap()[0].rows[0][0], json!(300));
    assert_eq!(orders_count(rw.as_ref()).await, json!(1000));
}

#[tokio::test]
#[ignore]
async fn exportar_y_visor() {
    let (s, _guard) = setup().await;
    let mut sink = Collect::default();
    s.stream("", "SELECT id FROM orders ORDER BY id DESC;", CancellationToken::new(), &mut sink).await.unwrap();
    assert_eq!((sink.rows.len(), sink.rows[0][0].clone(), sink.columns[0].name.as_str()), (1000, json!(1000), "id"));
    for bad in ["DELETE FROM orders", "SELECT 1; DELETE FROM orders", "SELECT 1) ; DELETE FROM orders; SELECT (1", "DROP TABLE orders", "COMMIT"] {
        assert!(s.stream("", bad, CancellationToken::new(), &mut Collect::default()).await.is_err(), "debería rechazar: {bad}");
    }
    let base = TableDataRequest {
        database: String::new(),
        schema: "main".into(),
        table: "orders".into(),
        filters: vec![TableFilter { column: "id".into(), operator: "BETWEEN".into(), value: "10".into(), value2: Some("19".into()) }],
        raw_where: None,
        order_by: Some(OrderBy { column: "id".into(), direction: "desc".into() }),
        limit: 3,
        offset: 0,
    };
    let r = s.table_data(&base, CancellationToken::new()).await.unwrap();
    assert_eq!((total(&*s, &base).await, r.result.rows[0][0].clone(), r.result.rows.len()), (10, json!(19), 3));
    let sneaky = TableDataRequest { raw_where: Some("1); DELETE FROM orders; SELECT (1".into()), ..base };
    assert!(s.table_data(&sneaky, CancellationToken::new()).await.is_err());
    assert_eq!(orders_count(s.as_ref()).await, json!(1000));
}

/// Una transacción que el script deja abierta se deshace y se avisa (ver `drivers::tx_tests`).
#[tokio::test]
#[ignore]
async fn transaccion_abierta_se_deshace_y_avisa() {
    let _guard = LOCK.lock().await;
    let (a, b) = (LibSqlDriver.open(cfg(false)).await.unwrap(), LibSqlDriver.open(cfg(false)).await.unwrap());
    crate::infrastructure::drivers::tx_tests::check(a, b, "begin").await;
}

/// Exportar a SQL y volver a cargarlo deja las mismas filas.
#[tokio::test]
#[ignore]
async fn el_sql_exportado_se_puede_volver_a_cargar() {
    let (s, _guard) = setup().await;
    exec(&*s, "drop table if exists nodidb_vuelta; create table nodidb_vuelta (id integer primary key, t text, b blob, r real, n, big integer, bo boolean, j json);
               insert into nodidb_vuelta values (1, 'it''s \\ \"q\" ñ', x'00ff27', 1.5e-7, 5, 9223372036854775807, 1, '\"hola\"'), (2, '', x'', 0.0, 'texto', -5, 0, '{\"a\": 1}'),
               (3, null, null, null, null, null, null, null)").await.unwrap();
    let text = "select id, quote(t), quote(b), quote(r), quote(n), quote(big), quote(bo), quote(j), typeof(r), typeof(n), typeof(big), typeof(bo) from nodidb_vuelta order by id";
    crate::modules::export::testing::round_trip(s.clone(), "", &["nodidb_vuelta"], "id", text).await;
    exec(&*s, "drop table nodidb_vuelta").await.unwrap();
}
