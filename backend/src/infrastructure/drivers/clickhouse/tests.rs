//! Contra el ClickHouse del grupo `nodidb-motores` (contenedor `clickhouse-global`, HTTP 8123, usuario `dev`).
//! Crean su propia base `nodidb_test`: `docker compose -f docker/motores/compose.yaml up -d clickhouse` y
//! `cargo test -- --ignored drivers::clickhouse`.

use std::collections::HashMap;
use std::sync::Arc;
use std::time::{Duration, Instant};

use serde_json::{json, Value};
use tokio_util::sync::CancellationToken;

use super::ClickHouseDriver;
use crate::modules::explorer::dtos::TableKind;
use crate::modules::export::testing::round_trip;
use crate::modules::query::dtos::{ColumnMeta, OrderBy, RunQueryRequest, TableDataRequest, TableFilter};
use crate::modules::query::totals::testing::{stops, total};
use crate::modules::shared::errors::AppError;
use crate::modules::shared::ports::{ConnectConfig, DbDriver, DbSession, RowSink};

const DB: &str = "nodidb_test";

/// Todos los tests rehacen las mismas tablas: de uno en uno.
static LOCK: tokio::sync::Mutex<()> = tokio::sync::Mutex::const_new(());

fn cfg(read_only: bool) -> ConnectConfig {
    ConnectConfig {
        engine: "clickhouse".into(),
        host: "127.0.0.1".into(),
        port: 8123,
        database: DB.into(),
        user: "dev".into(),
        auth_method: "password".into(),
        secrets: HashMap::from([("password".into(), "dev123".into())]),
        read_only,
        ..Default::default()
    }
}

fn run(sql: &str, limit: Option<u64>) -> RunQueryRequest {
    RunQueryRequest { database: DB.into(), sql: sql.into(), limit, offset: 0, timeout_sec: None }
}

async fn exec(s: &dyn DbSession, sql: &str) -> Result<Vec<crate::modules::query::dtos::QueryResult>, AppError> {
    s.run(&run(sql, None), CancellationToken::new()).await
}

async fn setup() -> (Arc<dyn DbSession>, tokio::sync::MutexGuard<'static, ()>) {
    let guard = LOCK.lock().await;
    let admin = ClickHouseDriver.open(ConnectConfig { database: "default".into(), ..cfg(false) }).await.unwrap();
    let create = RunQueryRequest { database: "default".into(), ..run(&format!("CREATE DATABASE IF NOT EXISTS {DB}"), None) };
    admin.run(&create, CancellationToken::new()).await.unwrap();
    let s = ClickHouseDriver.open(cfg(false)).await.unwrap();
    exec(
        s.as_ref(),
        "DROP VIEW IF EXISTS big_orders; DROP TABLE IF EXISTS orders;
         CREATE TABLE orders (id UInt32, customer_id UInt32, total Decimal(10, 2), big Int64, note Nullable(String),
                              tags Array(String), INDEX idx_note note TYPE bloom_filter GRANULARITY 1)
           ENGINE = MergeTree ORDER BY id COMMENT 'pedidos';
         INSERT INTO orders SELECT number + 1, 1 + number % 300, (number + 1) * 0.5, 9007199254740993, if(number % 2 = 0, 'par', NULL), ['a', 'b'] FROM numbers(1000);
         CREATE VIEW big_orders AS SELECT * FROM orders WHERE total > 100",
    )
    .await
    .unwrap();
    (s, guard)
}

async fn orders_count(s: &dyn DbSession) -> Value {
    exec(s, "SELECT count() FROM orders").await.unwrap()[0].rows[0][0].clone()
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

#[tokio::test]
#[ignore]
async fn explora_y_ejecuta() {
    let (s, _guard) = setup().await;
    assert!(ClickHouseDriver.test(&cfg(true)).await.unwrap().version.starts_with("ClickHouse 2"));
    assert!(s.list_databases().await.unwrap().iter().any(|d| d.name == DB));
    let tables = s.list_tables(DB, DB).await.unwrap();
    assert_eq!(tables.iter().map(|t| (t.name.as_str(), t.kind)).collect::<Vec<_>>(), vec![("big_orders", TableKind::View), ("orders", TableKind::Table)]);
    assert_eq!((tables[1].estimated_rows, tables[1].comment.as_deref()), (1000, Some("pedidos")));
    let d = s.table_details(DB, DB, "orders").await.unwrap();
    assert!(d.columns[0].is_primary_key && d.columns.iter().find(|c| c.name == "note").unwrap().nullable);
    assert!(d.indexes.iter().any(|i| i.is_primary) && d.indexes.iter().any(|i| i.name == "idx_note"));
    assert!(s.table_ddl(DB, DB, "orders").await.unwrap().starts_with("CREATE TABLE nodidb_test.orders"));

    let r = exec(s.as_ref(), "SELECT id, total, big, note, tags FROM orders ORDER BY id LIMIT 2").await.unwrap();
    assert_eq!(r[0].rows[0], vec![json!(1), json!("0.50"), json!("9007199254740993"), json!("par"), json!(["a", "b"])]);
    assert_eq!(r[0].columns[3].data_type, "String");
    let r = s.run(&run("SELECT number FROM numbers(100)", Some(10)), CancellationToken::new()).await.unwrap();
    assert!(r[0].truncated && r[0].rows.len() == 10);
    let r = exec(s.as_ref(), "INSERT INTO orders (id) VALUES (5000), (5001); SELECT 1").await.unwrap();
    assert_eq!(r[0].rows_affected, Some(2));
    let e = exec(s.as_ref(), "SELECT * FROM nope").await.unwrap_err();
    assert_eq!((e.code.as_deref(), e.db.unwrap().table.as_deref()), (Some("UNKNOWN_TABLE"), Some("nope")));
}

#[tokio::test]
#[ignore]
async fn solo_lectura_lo_impone_el_servidor() {
    let (rw, _guard) = setup().await;
    let s = ClickHouseDriver.open(cfg(true)).await.unwrap();
    for sql in [
        "INSERT INTO orders (id) VALUES (9999)",
        "DROP TABLE orders",
        "ALTER TABLE orders DELETE WHERE 1",
        "INSERT INTO FUNCTION file('nodidb_fuga.csv') SELECT * FROM orders",
        "SET readonly = 0",
        "SELECT 1 SETTINGS readonly = 0",
        "KILL QUERY WHERE 1",
        "SYSTEM DROP DNS CACHE",
    ] {
        assert!(exec(s.as_ref(), sql).await.is_err(), "debería fallar: {sql}");
    }
    assert_eq!(orders_count(rw.as_ref()).await, json!(1000));
}

#[tokio::test]
#[ignore]
async fn exportar_solo_una_consulta_de_lectura() {
    let (s, _guard) = setup().await;
    let mut sink = Collect::default();
    s.stream(DB, "SELECT id FROM orders ORDER BY id DESC;", CancellationToken::new(), &mut sink).await.unwrap();
    assert_eq!((sink.rows.len(), sink.rows[0][0].clone(), sink.columns[0].name.as_str()), (1000, json!(1000), "id"));
    for bad in [
        "INSERT INTO orders (id) VALUES (1)",
        "SELECT 1; DROP TABLE orders",
        "SELECT 1) ; DROP TABLE orders; SELECT (1",
        "DROP TABLE orders",
        "KILL QUERY WHERE 1",
        "INSERT INTO FUNCTION file('nodidb_fuga2.csv') SELECT 1",
    ] {
        assert!(s.stream(DB, bad, CancellationToken::new(), &mut Collect::default()).await.is_err(), "debería rechazar: {bad}");
    }
    assert_eq!(orders_count(s.as_ref()).await, json!(1000));
}

#[tokio::test]
#[ignore]
async fn visor_y_cancelar() {
    let (s, _guard) = setup().await;
    let base = TableDataRequest {
        database: DB.into(),
        schema: DB.into(),
        table: "orders".into(),
        filters: vec![TableFilter { column: "id".into(), operator: "BETWEEN".into(), value: "10".into(), value2: Some("19".into()) }],
        raw_where: None,
        order_by: Some(OrderBy { column: "id".into(), direction: "desc".into() }),
        limit: 3,
        offset: 0,
    };
    let r = s.table_data(&base, CancellationToken::new()).await.unwrap();
    assert_eq!((total(&*s, &base).await, r.result.rows[0][0].clone(), r.result.rows.len()), (10, json!(19), 3));
    let like = TableDataRequest { filters: vec![TableFilter { column: "note".into(), operator: "IS NULL".into(), value: String::new(), value2: None }], ..base.clone() };
    assert_eq!(total(&*s, &like).await, 500);
    let sneaky = TableDataRequest { raw_where: Some("1); DROP TABLE orders; SELECT (1".into()), ..base.clone() };
    assert!(s.table_data(&sneaky, CancellationToken::new()).await.is_err());

    let cancel = CancellationToken::new();
    let c2 = cancel.clone();
    tokio::spawn(async move {
        tokio::time::sleep(Duration::from_millis(500)).await;
        c2.cancel();
    });
    let started = Instant::now();
    let e = s.run(&run("SELECT count() FROM numbers_mt(100000000000)", None), cancel).await.unwrap_err();
    assert_eq!(e.code.as_deref(), Some("CANCELLED"));
    assert!(started.elapsed() < Duration::from_secs(5));
    assert_eq!(orders_count(s.as_ref()).await, json!(1000));

    // Un filtro con `\\`, tabulador o salto de línea llega entero al servidor.
    let odd = "C:\\temp\tx\ny";
    exec(s.as_ref(), r"INSERT INTO orders (id, note) VALUES (5000, 'C:\\temp\tx\ny')").await.unwrap();
    let slash = TableDataRequest { filters: vec![TableFilter { column: "note".into(), operator: "=".into(), value: odd.into(), value2: None }], ..base };
    assert_eq!(s.table_data(&slash, CancellationToken::new()).await.unwrap().result.rows[0][0], json!(5000));
}

/// Exportar a SQL y volver a cargarlo deja las mismas filas, también con listas, mapas y tuplas.
#[tokio::test]
#[ignore]
async fn el_sql_exportado_se_puede_volver_a_cargar() {
    let (s, _guard) = setup().await;
    exec(&*s, "drop table if exists vuelta").await.unwrap();
    exec(
        &*s,
        "create table vuelta (id Int32, n Array(Int64), t Array(Nullable(String)), aa Array(Array(String)), m Map(String, Int32), mi Map(Int32, Array(String)),
            tu Tuple(Int32, String), tn Tuple(a Int32, `b c` Array(String)), at Array(Tuple(String, Date)), l LowCardinality(String), d DateTime64(3), u UUID,
            e Enum8('a, b' = 1, 'c' = 2), ae Array(Enum8('x' = 1)), dc Array(Decimal(18, 2)), b Bool) engine = MergeTree order by id",
    )
    .await
    .unwrap();
    exec(
        &*s,
        "insert into vuelta values (1, [1, 9007199254740993], ['a b', NULL, 'it\\'s \\\\ \"q\"', ''], [['x'], [], ['y', 'z']], {'k 1': 1, 'k\\'2': 2}, {7: ['s']},
            (5, 'uno, dos'), (6, ['m', 'n']), [('p', '2024-01-02')], 'low', '2024-01-02 03:04:05.678', '61f0c404-5cb3-11e7-907b-a6006ad3dba0', 'a, b', ['x'], [1.10, 2.25], true),
            (2, [], [], [], {}, {}, (0, ''), (0, []), [], '', 0, '00000000-0000-0000-0000-000000000000', 'c', [], [], false)",
    )
    .await
    .unwrap();
    round_trip(s.clone(), DB, &["vuelta"], "id", "select toString(tuple(*)) from vuelta order by id").await;
    exec(&*s, "drop table vuelta").await.unwrap();
}

/// Lo que el visor deja de necesitar no sigue corriendo en el servidor.
#[tokio::test]
#[ignore]
async fn el_visor_para_en_el_servidor() {
    let (s, _guard) = setup().await;
    exec(&*s, "drop table if exists lenta").await.unwrap();
    exec(&*s, "create table lenta (id Int32) engine = MergeTree order by id").await.unwrap();
    exec(&*s, "insert into lenta select number from numbers(140)").await.unwrap();
    let running = "select toInt32(count()) from system.processes where query like '%sipHash64(number) = 1%' and query not like '%processes%'";
    stops(s.clone(), DB, DB, "lenta", "(select count() from numbers(100000000000) where sipHash64(number) = 1) >= 0", running).await;
    exec(&*s, "drop table lenta").await.unwrap();
}
