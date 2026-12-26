//! Exportar con el driver SQLite y un archivo temporal (no necesitan nada instalado).

use std::path::{Path, PathBuf};
use std::sync::Arc;

use tokio_util::sync::CancellationToken;

use super::dtos::{ExportFormat, ExportOptions, ExportRequest};
use super::Export;
use crate::infrastructure::drivers::sqlite::SqliteDriver;
use crate::modules::shared::ports::{ConnectConfig, DbDriver, DbSession};

const SCHEMA: &str = "
CREATE TABLE items (id INTEGER PRIMARY KEY, name TEXT, price NUMERIC(10,2), active BOOLEAN, meta TEXT);
INSERT INTO items VALUES (1, 'Café, \"molido\"', 12.5, 1, NULL), (2, 'Línea
doble|tubo', 3, 0, 'it''s');
WITH RECURSIVE n(i) AS (SELECT 3 UNION ALL SELECT i + 1 FROM n WHERE i < 2600)
INSERT INTO items SELECT i, 'Item ' || i, i * 0.25, i % 2, NULL FROM n;
";

fn temp(name: &str) -> PathBuf {
    std::env::temp_dir().join(format!("nodidb-export-{name}-{}", std::process::id()))
}

async fn session(name: &str) -> Arc<dyn DbSession> {
    let db = temp(&format!("{name}.db"));
    let _ = std::fs::remove_file(&db);
    rusqlite::Connection::open(&db).unwrap().execute_batch(SCHEMA).unwrap();
    let cfg = ConnectConfig { engine: "sqlite".into(), file_path: db.display().to_string(), auth_method: "none".into(), ..Default::default() };
    SqliteDriver.open(cfg).await.unwrap()
}

fn request(format: ExportFormat, path: &Path, sql: &str) -> ExportRequest {
    ExportRequest {
        connection_id: "c".into(),
        export_id: "e".into(),
        database: String::new(),
        sql: sql.into(),
        format,
        path: path.display().to_string(),
        options: ExportOptions { header: true, table: vec!["main".into(), "items".into()] },
    }
}

async fn export(name: &str, format: ExportFormat, sql: &str) -> (String, u64) {
    let s = session(name).await;
    let path = temp(name);
    let mut seen = Vec::new();
    let summary = Export { session: s }
        .execute(&request(format, &path, sql), CancellationToken::new(), |n| seen.push(n))
        .await
        .unwrap();
    // Progreso por lotes de 1000 hasta el total.
    assert_eq!(seen.last().copied().unwrap_or(0), summary.rows);
    assert!(summary.bytes > 0);
    let text = if format == ExportFormat::Xlsx { String::new() } else { std::fs::read_to_string(&path).unwrap() };
    (text, summary.rows)
}

#[tokio::test]
async fn exporta_todas_las_filas_en_csv() {
    let (csv, rows) = export("csv", ExportFormat::Csv, "SELECT id, name, price, active, meta FROM items ORDER BY id").await;
    assert_eq!(rows, 2600);
    let lines: Vec<&str> = csv.split("\r\n").collect();
    assert_eq!(lines[0], "id,name,price,active,meta");
    assert_eq!(lines[1], "1,\"Café, \"\"molido\"\"\",12.5,1,");
    // Un salto de línea dentro del valor va entre comillas.
    assert!(csv.contains("2,\"Línea\ndoble|tubo\",3,0,it's"), "{csv:.200}");
}

#[tokio::test]
async fn exporta_json_markdown_y_tsv() {
    let (json, _) = export("json", ExportFormat::Json, "SELECT id, name, meta FROM items WHERE id <= 2 ORDER BY id").await;
    let parsed: serde_json::Value = serde_json::from_str(&json).unwrap();
    assert_eq!(parsed[0]["name"], "Café, \"molido\"");
    assert!(parsed[0]["meta"].is_null());
    // Las columnas conservan su orden.
    assert!(json.find("\"id\"").unwrap() < json.find("\"name\"").unwrap());

    let (md, _) = export("md", ExportFormat::Markdown, "SELECT id, name FROM items WHERE id = 2").await;
    assert_eq!(md, "| id | name |\n| --- | --- |\n| 2 | Línea doble\\|tubo |\n");

    let (tsv, _) = export("tsv", ExportFormat::Tsv, "SELECT id, price FROM items WHERE id = 1").await;
    assert_eq!(tsv, "id\tprice\r\n1\t12.5\r\n");

    let (empty, rows) = export("vacio", ExportFormat::Json, "SELECT id FROM items WHERE id < 0").await;
    assert_eq!((empty.as_str(), rows), ("[]\n", 0));
}

#[tokio::test]
async fn exporta_insert_con_las_comillas_del_motor() {
    let (sql, _) = export("sql", ExportFormat::Sql, "SELECT id, name, meta FROM items WHERE id <= 2 ORDER BY id").await;
    let lines: Vec<&str> = sql.lines().collect();
    assert_eq!(lines[0], "INSERT INTO \"main\".\"items\" (\"id\", \"name\", \"meta\") VALUES (1, 'Café, \"molido\"', NULL);");
    assert!(sql.contains("'it''s'"), "{sql}");
}

#[tokio::test]
async fn exporta_excel_valido() {
    let (_, rows) = export("xlsx", ExportFormat::Xlsx, "SELECT * FROM items").await;
    assert_eq!(rows, 2600);
    let bytes = std::fs::read(temp("xlsx")).unwrap();
    // Un .xlsx es un ZIP.
    assert_eq!(&bytes[..2], b"PK");
}

#[tokio::test]
async fn errores_borran_el_archivo_a_medias() {
    let s = session("error").await;
    let path = temp("error");
    let err = Export { session: s.clone() }
        .execute(&request(ExportFormat::Csv, &path, "UPDATE items SET name = 'x'"), CancellationToken::new(), |_| {})
        .await
        .err()
        .unwrap();
    assert_eq!(err.code.as_deref(), Some("VALIDATION"));
    assert!(!path.exists());

    let cancel = CancellationToken::new();
    cancel.cancel();
    let err = Export { session: s }
        .execute(&request(ExportFormat::Csv, &path, "SELECT * FROM items"), cancel, |_| {})
        .await
        .err()
        .unwrap();
    assert_eq!(err.code.as_deref(), Some("CANCELLED"));
    assert!(!path.exists());
}

#[tokio::test]
async fn un_fallo_no_toca_el_archivo_que_ya_existia() {
    let s = session("previo").await;
    let path = temp("previo");
    std::fs::write(&path, "lo de antes").unwrap();
    let cancel = CancellationToken::new();
    cancel.cancel();
    let req = request(ExportFormat::Csv, &path, "SELECT id FROM items WHERE id = 1");
    assert!(Export { session: s.clone() }.execute(&req, cancel, |_| {}).await.is_err());
    assert_eq!(std::fs::read_to_string(&path).unwrap(), "lo de antes");
    Export { session: s }.execute(&req, CancellationToken::new(), |_| {}).await.unwrap();
    assert_eq!(std::fs::read_to_string(&path).unwrap(), "id\r\n1\r\n");
    assert!(!std::path::PathBuf::from(format!("{}{}", path.display(), super::PART)).exists());
}

#[tokio::test]
async fn binarios_enteros_y_columnas_repetidas() {
    let sql = "SELECT x'DE0AFF' AS b, 1 AS x, 2 AS x";
    assert_eq!(export("bin-csv", ExportFormat::Csv, sql).await.0, "b,x,x\r\n0xDE0AFF,1,2\r\n");
    assert_eq!(export("bin-json", ExportFormat::Json, sql).await.0, "[\n  {\"b\": \"0xDE0AFF\", \"x\": 1, \"x_2\": 2}\n]\n");
    assert!(export("bin-sql", ExportFormat::Sql, sql).await.0.contains("VALUES (X'DE0AFF', 1, 2)"));
    // Un binario que no cabe en una celda de Excel no estropea la exportación.
    assert_eq!(export("bin-xlsx", ExportFormat::Xlsx, "SELECT zeroblob(50000) AS b").await.1, 1);
}

#[tokio::test]
async fn no_repite_escrituras_al_exportar() {
    let s = session("escritura").await;
    let path = temp("escritura");
    let err = Export { session: s.clone() }
        .execute(&request(ExportFormat::Csv, &path, "INSERT INTO items (id, name) VALUES (9999, 'x') RETURNING id"), CancellationToken::new(), |_| {})
        .await
        .err()
        .unwrap();
    assert!(err.message.contains("consultas de lectura"), "{}", err.message);
    let r = s.run(&crate::modules::query::dtos::RunQueryRequest { database: String::new(), sql: "select count(*) from items where id = 9999".into(), limit: None, offset: 0, timeout_sec: None }, CancellationToken::new()).await.unwrap();
    assert_eq!(r[0].rows[0][0], serde_json::json!(0));
}
