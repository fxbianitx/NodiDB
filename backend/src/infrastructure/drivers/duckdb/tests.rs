//! Tests del driver DuckDB con un archivo temporal (no necesitan nada instalado).

use std::path::PathBuf;

use serde_json::{json, Value};
use tokio_util::sync::CancellationToken;

use super::DuckDbDriver;
use crate::modules::explorer::dtos::TableKind;
use crate::modules::query::dtos::{ColumnMeta, OrderBy, RunQueryRequest, TableDataRequest, TableFilter};
use crate::modules::query::totals::testing::{espera_su_turno, para_en_cualquier_momento, stops, total};
use crate::modules::shared::errors::AppError;
use crate::modules::shared::ports::{ConnectConfig, DbDriver, DbSession, RowSink};

const SCHEMA: &str = "
CREATE TABLE customers (id INTEGER PRIMARY KEY, email VARCHAR NOT NULL UNIQUE, name VARCHAR, vip BOOLEAN DEFAULT false);
CREATE TABLE orders (
  id INTEGER PRIMARY KEY,
  customer_id INTEGER NOT NULL REFERENCES customers(id),
  total DECIMAL(10,2),
  note BLOB,
  created_at TIMESTAMP DEFAULT TIMESTAMP '2026-01-02 03:04:05',
  tags VARCHAR[]
);
CREATE INDEX orders_customer_idx ON orders(customer_id);
CREATE VIEW big_orders AS SELECT * FROM orders WHERE total > 100;
CREATE MACRO doble(x) AS x * 2;
INSERT INTO customers SELECT i, 'c' || i || '@x.com', 'Cliente ' || i, i % 10 = 0 FROM range(1, 301) t(i);
INSERT INTO orders (id, customer_id, total, note, tags) SELECT i, 1 + i % 300, i * 0.5, '\\x00\\xFF'::BLOB, ['a', 'b'] FROM range(1, 1001) t(i);
";

fn sample_db(name: &str) -> PathBuf {
    let path = std::env::temp_dir().join(format!("nodidb-test-{name}-{}.duckdb", std::process::id()));
    let _ = std::fs::remove_file(&path);
    ::duckdb::Connection::open(&path).unwrap().execute_batch(SCHEMA).unwrap();
    path
}

fn cfg(path: &PathBuf, read_only: bool) -> ConnectConfig {
    ConnectConfig { engine: "duckdb".into(), file_path: path.display().to_string(), auth_method: "none".into(), read_only, ..Default::default() }
}

fn run(sql: &str, limit: Option<u64>) -> RunQueryRequest {
    RunQueryRequest { database: String::new(), sql: sql.into(), limit, offset: 0, timeout_sec: None }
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

async fn stream(s: &dyn DbSession, sql: &str) -> Result<Collect, AppError> {
    let mut sink = Collect::default();
    s.stream("", sql, CancellationToken::new(), &mut sink).await.map(|_| sink)
}

async fn orders_count(s: &dyn DbSession) -> Value {
    s.run(&run("SELECT count(*) FROM orders", None), CancellationToken::new()).await.unwrap()[0].rows[0][0].clone()
}

#[tokio::test]
async fn prueba_y_explora() {
    let path = sample_db("explora");
    assert!(DuckDbDriver.test(&cfg(&path, false)).await.unwrap().version.starts_with("DuckDB v"));
    let err = DuckDbDriver.test(&cfg(&PathBuf::from("/no/existe.duckdb"), false)).await.err().unwrap();
    assert_eq!(err.code.as_deref(), Some("NOT_FOUND"));

    let s = DuckDbDriver.open(cfg(&path, true)).await.unwrap();
    assert_eq!(s.list_schemas("").await.unwrap().iter().map(|x| x.name.as_str()).collect::<Vec<_>>(), vec!["main"]);
    let tables = s.list_tables("", "main").await.unwrap();
    assert_eq!(tables.iter().map(|t| t.name.as_str()).collect::<Vec<_>>(), vec!["big_orders", "customers", "orders"]);
    assert_eq!(tables[0].kind, TableKind::View);

    let d = s.table_details("", "main", "orders").await.unwrap();
    let fk = d.columns.iter().find(|c| c.name == "customer_id").unwrap().foreign_key.clone().unwrap();
    assert_eq!((fk.table.as_str(), fk.column.as_str()), ("customers", "id"));
    assert!(d.columns[0].is_primary_key && !d.columns[0].nullable);
    assert!(d.indexes.iter().any(|i| i.is_primary) && d.indexes.iter().any(|i| i.name == "orders_customer_idx" && i.columns == ["customer_id"]));
    let into = s.table_details("", "main", "customers").await.unwrap().relations_in;
    assert_eq!(into[0].from_table, "main.orders");
    assert!(s.table_ddl("", "main", "orders").await.unwrap().contains("CREATE INDEX orders_customer_idx"));
    assert_eq!(s.list_functions("", "main").await.unwrap()[0].name, "doble");
}

#[tokio::test]
async fn ejecuta_y_convierte_valores() {
    let path = sample_db("ejecuta");
    let s = DuckDbDriver.open(cfg(&path, false)).await.unwrap();
    let r = s.run(&run("SELECT id, total, note, created_at, tags FROM orders ORDER BY id", Some(5)), CancellationToken::new()).await.unwrap();
    assert!(r[0].truncated);
    assert_eq!(r[0].rows[0], vec![json!(1), json!("0.50"), json!("(binario 2 B)"), json!("2026-01-02 03:04:05"), json!(["a", "b"])]);
    assert_eq!(r[0].columns[1].data_type, "decimal(10,2)");
    let r = s.run(&run("UPDATE customers SET vip = true WHERE id <= 3; SELECT doble(21)", None), CancellationToken::new()).await.unwrap();
    assert_eq!((r[0].rows_affected, r[1].rows[0][0].clone()), (Some(3), json!(42)));
}

#[tokio::test]
async fn solo_lectura_lo_impone_el_motor() {
    let path = sample_db("lectura");
    let s = DuckDbDriver.open(cfg(&path, true)).await.unwrap();
    let csv = std::env::temp_dir().join("nodidb-fuga.csv").display().to_string().replace('\\', "/");
    for sql in [
        "INSERT INTO customers VALUES (999, 'x', 'x', false)".to_string(),
        "BEGIN; DELETE FROM orders; COMMIT".to_string(),
        "DROP TABLE orders".to_string(),
        format!("COPY orders TO '{csv}'"),
        "SET enable_external_access = true".to_string(),
        "SET access_mode = 'READ_WRITE'".to_string(),
        format!("ATTACH '{csv}.duckdb' AS otra"),
    ] {
        assert!(s.run(&run(&sql, None), CancellationToken::new()).await.is_err(), "debería fallar: {sql}");
    }
    assert!(!std::path::Path::new(&csv).exists());
    assert_eq!(orders_count(s.as_ref()).await, json!(1000));
}

#[tokio::test]
async fn exportar_solo_una_consulta_de_lectura() {
    let path = sample_db("exportar");
    // Conexión de escritura: la protección no depende del ajuste «Solo lectura».
    let s = DuckDbDriver.open(cfg(&path, false)).await.unwrap();
    let all = stream(s.as_ref(), "SELECT id FROM orders ORDER BY id DESC;").await.unwrap();
    assert_eq!((all.rows.len(), all.rows[0][0].clone(), all.columns[0].name.as_str()), (1000, json!(1000), "id"));
    for bad in ["COMMIT", "DELETE FROM orders", "SELECT 1; DELETE FROM orders", "DROP TABLE orders", "CHECKPOINT"] {
        assert!(stream(s.as_ref(), bad).await.is_err(), "debería rechazar: {bad}");
    }
    assert_eq!(orders_count(s.as_ref()).await, json!(1000));
}

#[tokio::test]
async fn visor_de_tabla() {
    let path = sample_db("visor");
    let s = DuckDbDriver.open(cfg(&path, false)).await.unwrap();
    let base = TableDataRequest {
        database: String::new(),
        schema: "main".into(),
        table: "customers".into(),
        filters: vec![TableFilter { column: "id".into(), operator: "BETWEEN".into(), value: "10".into(), value2: Some("19".into()) }],
        raw_where: None,
        order_by: Some(OrderBy { column: "id".into(), direction: "desc".into() }),
        limit: 3,
        offset: 0,
    };
    let r = s.table_data(&base, CancellationToken::new()).await.unwrap();
    assert_eq!((total(&*s, &base).await, r.result.rows[0][0].clone()), (10, json!(19)));
    let like = TableDataRequest { filters: vec![TableFilter { column: "id".into(), operator: "LIKE".into(), value: "29%".into(), value2: None }], ..base.clone() };
    assert_eq!(total(&*s, &like).await, 11);
    // Una condición libre no puede colar otra sentencia.
    let sneaky = TableDataRequest { raw_where: Some("true); DELETE FROM orders; SELECT (1".into()), table: "orders".into(), ..base };
    assert!(s.table_data(&sneaky, CancellationToken::new()).await.is_err());
    assert_eq!(orders_count(s.as_ref()).await, json!(1000));
}

/// Una transacción que el script deja abierta se deshace y se avisa (ver `drivers::tx_tests`).
#[tokio::test]
async fn transaccion_abierta_se_deshace_y_avisa() {
    let path = sample_db("tx");
    let s = DuckDbDriver.open(cfg(&path, false)).await.unwrap();
    crate::infrastructure::drivers::tx_tests::check(s.clone(), s, "begin").await;
    let _ = std::fs::remove_file(path);
}

/// Exportar a SQL y volver a cargarlo deja las mismas filas, también con listas, estructuras y mapas.
#[tokio::test]
async fn el_sql_exportado_se_puede_volver_a_cargar() {
    let path = std::env::temp_dir().join(format!("nodidb-test-vuelta-{}.duckdb", std::process::id()));
    let _ = std::fs::remove_file(&path);
    ::duckdb::Connection::open(&path)
        .unwrap()
        .execute_batch(
            "create table t (id int, n int[], s varchar[], aa int[][], st struct(x int, y varchar), l struct(x int)[], m map(varchar, int), mi map(int, varchar),
                b blob, d decimal(20, 2)[], f date[], h hugeint, i interval, ts timestamp, u uuid);
             insert into t values (1, [1, null, 3], ['a b', 'it''s', null, '', '[x], \"q\"', 'null'], [[1], [], [2, 3]], {'x': 1, 'y': 'dos, tres'}, [{'x': 1}, null],
                map {'k 1': 1, 'k''2': 2}, map {5: 'cinco'}, '\\x00\\xFF'::blob, [1.10, 22.25], ['2024-01-02'::date], 170141183460469231731687303715884105727,
                interval '1 month 2 days 3 seconds', '2024-01-02 03:04:05.678', '61f0c404-5cb3-11e7-907b-a6006ad3dba0'),
                (2, [], [], [], null, [], map {}, null, null, null, null, null, null, null, null);",
        )
        .unwrap();
    let s = DuckDbDriver.open(cfg(&path, false)).await.unwrap();
    crate::modules::export::testing::round_trip(s, "", &["t"], "id", "select t::varchar from t order by id").await;
    let _ = std::fs::remove_file(&path);
}

/// Lo que el visor deja de necesitar no sigue corriendo en el servidor.
#[tokio::test]
async fn el_visor_para_en_el_servidor() {
    let path = sample_db("para");
    let s = DuckDbDriver.open(cfg(&path, true)).await.unwrap();
    let slow = "(select count(*) from range(300000) a, range(300000) b where a.range % 7 > b.range % 11) > 0";
    stops(s.clone(), "", "main", "orders", slow, "select 0").await;
    espera_su_turno(s, "main", "orders", "select count(*) from range(60000) a, range(2000) b where a.range % 7 > b.range % 11").await;
    let _ = std::fs::remove_file(&path);
}

#[tokio::test]
async fn cancelar_en_cualquier_momento() {
    let path = sample_db("momento");
    let s = DuckDbDriver.open(cfg(&path, true)).await.unwrap();
    para_en_cualquier_momento(s, "", "main", "orders", "(select count(*) from range(300000) a, range(300000) b where a.range % 7 > b.range % 11) > 0").await;
    let _ = std::fs::remove_file(&path);
}
