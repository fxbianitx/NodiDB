//! Tests del driver SQLite con un archivo temporal (no necesitan nada instalado).

use std::path::PathBuf;

use tokio_util::sync::CancellationToken;

use super::SqliteDriver;
use crate::modules::explorer::dtos::TableKind;
use crate::modules::query::dtos::{OrderBy, RunQueryRequest, TableDataRequest, TableFilter};
use crate::modules::query::totals::testing::{espera_su_turno, para_en_cualquier_momento, stops, total};
use crate::modules::shared::ports::{ConnectConfig, DbDriver};

const SCHEMA: &str = "
CREATE TABLE customers (id INTEGER PRIMARY KEY, email TEXT NOT NULL UNIQUE, name TEXT, vip BOOLEAN DEFAULT 0);
CREATE TABLE orders (
  id INTEGER PRIMARY KEY,
  customer_id INTEGER NOT NULL REFERENCES customers(id),
  total NUMERIC(10,2),
  note BLOB,
  created_at TEXT DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX orders_customer_idx ON orders(customer_id);
CREATE VIEW big_orders AS SELECT * FROM orders WHERE total > 100;
WITH RECURSIVE n(i) AS (SELECT 1 UNION ALL SELECT i + 1 FROM n WHERE i < 300)
INSERT INTO customers (email, name, vip) SELECT 'c' || i || '@x.com', 'Cliente ' || i, i % 10 = 0 FROM n;
WITH RECURSIVE n(i) AS (SELECT 1 UNION ALL SELECT i + 1 FROM n WHERE i < 1000)
INSERT INTO orders (customer_id, total, note) SELECT 1 + i % 300, i * 0.5, x'00ff' FROM n;
";

fn sample_db(name: &str) -> PathBuf {
    let path = std::env::temp_dir().join(format!("nodidb-test-{name}-{}.db", std::process::id()));
    let _ = std::fs::remove_file(&path);
    rusqlite::Connection::open(&path).unwrap().execute_batch(SCHEMA).unwrap();
    path
}

fn cfg(path: &PathBuf, read_only: bool) -> ConnectConfig {
    ConnectConfig { engine: "sqlite".into(), file_path: path.display().to_string(), auth_method: "none".into(), read_only, ..Default::default() }
}

fn run(sql: &str, limit: Option<u64>) -> RunQueryRequest {
    RunQueryRequest { database: String::new(), sql: sql.into(), limit, offset: 0, timeout_sec: None }
}

#[tokio::test]
async fn prueba_y_explora() {
    let path = sample_db("explora");
    assert!(SqliteDriver.test(&cfg(&path, false)).await.unwrap().version.starts_with("SQLite 3."));

    let err = SqliteDriver.test(&cfg(&PathBuf::from("/no/existe.db"), false)).await.err().unwrap();
    assert_eq!(err.code.as_deref(), Some("NOT_FOUND"));

    let s = SqliteDriver.open(cfg(&path, false)).await.unwrap();
    assert_eq!(s.list_schemas("").await.unwrap()[0].name, "main");
    let tables = s.list_tables("", "main").await.unwrap();
    assert_eq!(tables.iter().map(|t| t.name.as_str()).collect::<Vec<_>>(), vec!["big_orders", "customers", "orders"]);
    assert_eq!(tables[0].kind, TableKind::View);
    assert_eq!(tables[2].estimated_rows, 1000);

    let d = s.table_details("", "main", "orders").await.unwrap();
    let fk = d.columns.iter().find(|c| c.name == "customer_id").unwrap().foreign_key.clone().unwrap();
    assert_eq!((fk.table.as_str(), fk.column.as_str()), ("customers", "id"));
    assert!(d.indexes.iter().any(|i| i.is_primary) && d.indexes.iter().any(|i| i.name == "orders_customer_idx"));
    let c = s.table_details("", "main", "customers").await.unwrap();
    assert_eq!(c.relations_in[0].from_table, "main.orders");

    let ddl = s.table_ddl("", "main", "orders").await.unwrap();
    assert!(ddl.starts_with("CREATE TABLE orders") && ddl.contains("CREATE INDEX orders_customer_idx"), "{ddl}");
    let _ = std::fs::remove_file(path);
}

#[tokio::test]
async fn ejecuta_limita_y_respeta_solo_lectura() {
    let path = sample_db("ejecuta");
    let s = SqliteDriver.open(cfg(&path, false)).await.unwrap();
    let res = s
        .run(&run("select 1, 2.5, 'a', null, x'0102'; select * from orders; update customers set vip = 1 where id < 4", Some(50)), CancellationToken::new())
        .await
        .unwrap();
    assert_eq!(serde_json::to_string(&res[0].rows[0]).unwrap(), r#"[1,2.5,"a",null,"(binario 2 B)"]"#);
    assert_eq!((res[1].rows.len(), res[1].truncated), (50, true));
    assert_eq!(res[1].columns[2].data_type, "numeric(10,2)");
    assert_eq!(res[2].rows_affected, Some(3));

    let err = s.run(&run("select 1;\nselect * from nada", None), CancellationToken::new()).await.err().unwrap();
    assert_eq!(err.line, Some(2));
    assert!(err.message.contains("no such table"), "{}", err.message);

    let ro = SqliteDriver.open(cfg(&path, true)).await.unwrap();
    let err = ro.run(&run("delete from orders", None), CancellationToken::new()).await.err().unwrap();
    assert!(err.message.contains("readonly") || err.message.contains("read-only") || err.message.contains("read only"), "{}", err.message);
    let _ = std::fs::remove_file(path);
}

#[tokio::test]
async fn cancela_una_consulta_larga() {
    let path = sample_db("cancela");
    let s = SqliteDriver.open(cfg(&path, false)).await.unwrap();
    let cancel = CancellationToken::new();
    let c2 = cancel.clone();
    tokio::spawn(async move {
        tokio::time::sleep(std::time::Duration::from_millis(200)).await;
        c2.cancel();
    });
    let slow = "WITH RECURSIVE n(i) AS (SELECT 1 UNION ALL SELECT i + 1 FROM n) SELECT count(*) FROM n";
    let err = s.run(&run(slow, None), cancel).await.err().unwrap();
    assert_eq!(err.code.as_deref(), Some("CANCELLED"));
    let _ = std::fs::remove_file(path);
}

#[tokio::test]
async fn datos_de_tabla_con_filtros() {
    let path = sample_db("datos");
    let s = SqliteDriver.open(cfg(&path, false)).await.unwrap();
    let req = TableDataRequest {
        database: String::new(),
        schema: "main".into(),
        table: "orders".into(),
        filters: vec![
            TableFilter { column: "customer_id".into(), operator: "IN".into(), value: "1, 2, 3".into(), value2: None },
            TableFilter { column: "total".into(), operator: ">".into(), value: "100".into(), value2: None },
        ],
        raw_where: None,
        order_by: Some(OrderBy { column: "total".into(), direction: "desc".into() }),
        limit: 5,
        offset: 0,
    };
    let data = s.table_data(&req, CancellationToken::new()).await.unwrap();
    assert_eq!(data.result.rows.len(), 5);
    let filtered = total(&*s, &req).await;
    assert!(filtered > 5 && filtered < 20, "{filtered}");
    assert!(data.result.statement.contains("IN ('1', '2', '3')"), "{}", data.result.statement);
    assert!(data.result.statement.contains("ORDER BY \"total\" DESC, \"id\""), "{}", data.result.statement);

    // Siguiente página con los mismos filtros: el total que ya se sabe no se vuelve a contar.
    let next = s.table_data(&TableDataRequest { offset: 5, ..req.clone() }, CancellationToken::new()).await.unwrap();
    assert_ne!(next.result.rows, data.result.rows);

    // Sin orden elegido: clave primaria; en una vista no hay clave ni rowid.
    let plain = s.table_data(&TableDataRequest { filters: vec![], order_by: None, ..req.clone() }, CancellationToken::new()).await.unwrap();
    assert!(plain.result.statement.contains("ORDER BY \"id\""), "{}", plain.result.statement);
    let view = s.table_data(&TableDataRequest { table: "big_orders".into(), filters: vec![], order_by: None, ..req }, CancellationToken::new()).await.unwrap();
    assert!(!view.result.statement.contains("ORDER BY"), "{}", view.result.statement);
    let _ = std::fs::remove_file(path);
}

#[tokio::test]
async fn errores_estructurados_con_posicion() {
    use crate::modules::shared::db_message::Severity;
    let path = sample_db("errores");
    let s = SqliteDriver.open(cfg(&path, false)).await.unwrap();
    let e = s.run(&run("select 1;\nselect emial from customers", None), CancellationToken::new()).await.err().unwrap();
    let db = e.db.as_ref().expect("db");
    assert_eq!((db.engine.as_str(), db.severity, db.code.as_deref()), ("sqlite", Severity::Error, Some("SQLITE_ERROR")));
    assert_eq!(db.column.as_deref(), Some("emial"));
    assert_eq!((e.line, e.position), (Some(2), Some(8)));

    let e = s.run(&run("insert into customers (email) values ('c1@x.com')", None), CancellationToken::new()).await.err().unwrap();
    let db = e.db.unwrap();
    assert_eq!(db.code.as_deref(), Some("SQLITE_CONSTRAINT_UNIQUE"));
    assert_eq!((db.table.as_deref(), db.column.as_deref()), (Some("customers"), Some("email")));

    let ro = SqliteDriver.open(cfg(&path, true)).await.unwrap();
    let e = ro.run(&run("delete from orders", None), CancellationToken::new()).await.err().unwrap();
    assert!(e.db.unwrap().code.unwrap().starts_with("SQLITE_READONLY"));
    let _ = std::fs::remove_file(path);
}

fn update(table: &str, key: serde_json::Value, original: serde_json::Value, changes: serde_json::Value) -> crate::modules::editing::dtos::UpdateRowsRequest {
    crate::modules::editing::testing::update("main", table, key, original, changes)
}

#[tokio::test]
async fn permisos_y_edicion_de_filas() {
    use crate::modules::editing::dtos::{AccessReason, InputKind};
    use crate::modules::editing::testing::{update_many, UpdateOne};
    use serde_json::json;

    let path = sample_db("edita");
    rusqlite::Connection::open(&path)
        .unwrap()
        .execute_batch("CREATE TABLE logs (msg TEXT); CREATE TABLE calc (id INTEGER PRIMARY KEY, a INT, doble INT GENERATED ALWAYS AS (a * 2)); INSERT INTO calc (id, a) VALUES (1, 2);
         CREATE TABLE opts (id INTEGER PRIMARY KEY, status TEXT NOT NULL CHECK (status IN ('on', 'off')), flag BOOLEAN, at DATETIME, n REAL);
         INSERT INTO opts VALUES (1, 'on', 1, '2024-01-01 10:00:00', 1.5), (2, 'off', 0, NULL, NULL);")
        .unwrap();

    // Solo lectura: ni la conexión ni las tablas, y el guardado se rechaza.
    let ro = SqliteDriver.open(cfg(&path, true)).await.unwrap();
    assert_eq!(ro.connection_access("").await.unwrap().reason, Some(AccessReason::ReadOnlySetting));
    assert_eq!(ro.table_access("", "main", "customers").await.unwrap().reason, Some(AccessReason::ReadOnlySetting));
    let err = ro.update_row(&update("customers", json!({ "id": 1 }), json!({ "name": "Cliente 1" }), json!({ "name": "X" }))).await.unwrap_err();
    assert_eq!(err.code.as_deref(), Some("READ_ONLY"));

    let s = SqliteDriver.open(cfg(&path, false)).await.unwrap();
    assert!(s.connection_access("").await.unwrap().writable);
    let a = s.table_access("", "main", "orders").await.unwrap();
    assert!(a.editable, "{a:?}");
    assert_eq!(a.key_columns, ["id"]);
    assert_eq!(a.read_only_columns, ["note"]);
    assert_eq!(s.table_access("", "main", "big_orders").await.unwrap().reason, Some(AccessReason::NotATable));
    assert_eq!(s.table_access("", "main", "logs").await.unwrap().reason, Some(AccessReason::NoPrimaryKey));
    assert_eq!(s.table_access("", "main", "calc").await.unwrap().read_only_columns, ["doble"]);
    assert!(s.table_access("", "main", "no_existe").await.is_err());

    // Vista previa: la sentencia, sin tocar nada.
    let mut preview = update("customers", json!({ "id": 1 }), json!({ "name": "Cliente 1" }), json!({ "name": "O'Brien" }));
    preview.dry_run = true;
    let p = s.update_row(&preview).await.unwrap();
    assert_eq!(p.statement, "UPDATE \"main\".\"customers\"\nSET \"name\" = 'O''Brien'\nWHERE \"id\" = 1;");
    assert!(p.row.is_empty());

    // Guarda y devuelve la fila como quedó (la afinidad convierte el texto «1» a entero).
    let r = s
        .update_row(&update("customers", json!({ "id": 1 }), json!({ "name": "Cliente 1", "vip": 0 }), json!({ "name": "O'Brien", "vip": "1" })))
        .await
        .unwrap();
    let col = |name: &str| r.columns.iter().position(|c| c.name == name).unwrap();
    assert_eq!(r.row[col("name")], json!("O'Brien"));
    assert_eq!(r.row[col("vip")], json!(1));

    // Conflicto: el original ya no coincide → no se escribe nada.
    let err = s.update_row(&update("customers", json!({ "id": 1 }), json!({ "name": "Cliente 1" }), json!({ "name": "Otro" }))).await.unwrap_err();
    assert_eq!(err.code.as_deref(), Some("CONFLICT"), "{}", err.message);
    // Fila borrada.
    let err = s.update_row(&update("customers", json!({ "id": 9999 }), json!({ "name": "x" }), json!({ "name": "y" }))).await.unwrap_err();
    assert_eq!(err.code.as_deref(), Some("ROW_NOT_FOUND"));
    // Error del motor (UNIQUE): llega tal cual y la fila sigue igual.
    let err = s
        .update_row(&update("customers", json!({ "id": 2 }), json!({ "email": "c2@x.com" }), json!({ "email": "c3@x.com" })))
        .await
        .unwrap_err();
    assert!(err.db.is_some(), "{}", err.message);
    // NULL en una columna NOT NULL.
    assert!(s.update_row(&update("customers", json!({ "id": 2 }), json!({ "email": "c2@x.com" }), json!({ "email": null }))).await.is_err());
    // Columna generada: no se puede escribir.
    let err = s.update_row(&update("calc", json!({ "id": 1 }), json!({ "doble": 0 }), json!({ "doble": "4" }))).await.unwrap_err();
    assert_eq!(err.code.as_deref(), Some("READ_ONLY"));

    // Cambiar una clave con filas que dependen de ella: lo impide la clave foránea.
    let err = s.update_row(&update("customers", json!({ "id": 3 }), json!({ "id": 3 }), json!({ "id": "5003" }))).await.unwrap_err();
    assert_eq!(err.code.as_deref(), Some("SQLITE_CONSTRAINT_FOREIGNKEY"));
    // Sin dependencias: se relee por la clave nueva (y la columna generada se recalcula).
    let r = s.update_row(&update("calc", json!({ "id": 1 }), json!({ "id": 1, "a": 2 }), json!({ "id": "7", "a": "5" }))).await.unwrap();
    assert_eq!(r.row, vec![json!(7), json!(5), json!(10)]);

    let check = s.run(&run("select name, vip from customers where id = 1; select count(*) from customers where id = 2 and email = 'c2@x.com'", None), CancellationToken::new()).await.unwrap();
    assert_eq!(check[0].rows[0], vec![json!("O'Brien"), json!(1)]);
    assert_eq!(check[1].rows[0][0], json!(1));

    // Editor de cada columna: opciones del CHECK, booleano 1/0, fecha y nulos.
    let a = s.table_access("", "main", "opts").await.unwrap();
    let c = |n: &str| a.columns.iter().find(|c| c.name == n).unwrap().clone();
    assert_eq!((c("status").input, c("status").nullable), (InputKind::Enum, false));
    assert_eq!(c("status").options.unwrap(), ["on", "off"]);
    assert_eq!((c("flag").input, c("flag").options.unwrap()), (InputKind::Boolean, vec!["1".to_string(), "0".to_string()]));
    assert_eq!((c("at").input, c("at").nullable), (InputKind::DateTime, true));
    assert_eq!(c("n").input, InputKind::Number);
    assert!(!c("id").nullable);

    // Varias filas en una transacción: todas o ninguna.
    let r = s
        .update_rows(&update_many("main", "opts", vec![
            (json!({ "id": 1 }), json!({ "status": "on" }), json!({ "status": "off" })),
            (json!({ "id": 2 }), json!({ "status": "off", "at": null }), json!({ "status": "on", "at": "2024-05-06 07:08:09" })),
        ]))
        .await
        .unwrap();
    assert_eq!(r.statements.len(), 2);
    assert_eq!(r.rows[1].row, vec![json!(2), json!("on"), json!(0), json!("2024-05-06 07:08:09"), json!(null)]);
    // La segunda fila choca (el original ya no coincide): la primera tampoco se guarda.
    let err = s
        .update_rows(&update_many("main", "opts", vec![
            (json!({ "id": 1 }), json!({ "status": "off" }), json!({ "status": "on" })),
            (json!({ "id": 2 }), json!({ "status": "off" }), json!({ "status": "off" })),
        ]))
        .await
        .unwrap_err();
    assert_eq!((err.code.as_deref(), err.row), (Some("CONFLICT"), Some(1)));
    // Un valor fuera del CHECK lo rechaza el motor, con la fila que falló.
    let err = s
        .update_rows(&update_many("main", "opts", vec![
            (json!({ "id": 2 }), json!({ "n": null }), json!({ "n": "2" })),
            (json!({ "id": 1 }), json!({ "status": "off" }), json!({ "status": "otro" })),
        ]))
        .await
        .unwrap_err();
    assert_eq!(err.row, Some(1), "{}", err.message);
    let check = s.run(&run("select status, n from opts order by id", None), CancellationToken::new()).await.unwrap();
    assert_eq!(check[0].rows, vec![vec![json!("off"), json!(1.5)], vec![json!("on"), json!(null)]]);
    let _ = std::fs::remove_file(&path);
}

#[tokio::test]
async fn anade_y_borra_filas() {
    let path = sample_db("altas");
    rusqlite::Connection::open(&path)
        .unwrap()
        .execute_batch("CREATE TABLE notas (id INTEGER PRIMARY KEY, texto TEXT NOT NULL, creada TEXT DEFAULT CURRENT_TIMESTAMP);")
        .unwrap();
    let s = SqliteDriver.open(cfg(&path, false)).await.unwrap();
    crate::modules::editing::testing::alta_y_baja(&s, "", "main", "notas", true).await;
}

/// Lo que envía «Explicar plan»: el plan legible, sin ejecutar nada, también en solo lectura.
#[tokio::test]
async fn explica_el_plan_sin_ejecutar() {
    let path = sample_db("plan");
    for read_only in [false, true] {
        let s = SqliteDriver.open(cfg(&path, read_only)).await.unwrap();
        let exec = |sql: &'static str| {
            let s = s.clone();
            async move { s.run(&run(sql, None), CancellationToken::new()).await.unwrap().remove(0) }
        };
        let plan = exec("EXPLAIN QUERY PLAN SELECT * FROM orders WHERE customer_id = 1").await;
        assert_eq!(plan.columns.last().unwrap().name, "detail");
        assert!(plan.rows[0].last().unwrap().as_str().unwrap().contains("orders_customer_idx"), "{:?}", plan.rows);
        exec("EXPLAIN QUERY PLAN DELETE FROM orders").await;
        assert_eq!(exec("SELECT count(*) FROM orders").await.rows[0][0], serde_json::json!(1000));
    }
    let _ = std::fs::remove_file(path);
}

/// Una transacción que el script deja abierta se deshace y se avisa (ver `drivers::tx_tests`).
#[tokio::test]
async fn transaccion_abierta_se_deshace_y_avisa() {
    let path = sample_db("tx");
    let (a, b) = (SqliteDriver.open(cfg(&path, false)).await.unwrap(), SqliteDriver.open(cfg(&path, false)).await.unwrap());
    crate::infrastructure::drivers::tx_tests::check(a, b, "begin").await;
    let _ = std::fs::remove_file(path);
}

/// Exportar a SQL y volver a cargarlo deja las mismas filas.
#[tokio::test]
async fn el_sql_exportado_se_puede_volver_a_cargar() {
    let path = sample_db("vuelta");
    rusqlite::Connection::open(&path)
        .unwrap()
        .execute_batch(
            "create table vuelta (id integer primary key, t text, b blob, r real, n, big integer, bo boolean, j json);
             insert into vuelta values (1, 'it''s \\ \"q\" ñ', x'00ff27', 1.5e-7, 5, 9223372036854775807, 1, '\"hola\"'), (2, '', x'', 0.0, 'texto', -5, 0, '{\"a\": 1}'),
                (3, null, null, null, null, null, null, null);",
        )
        .unwrap();
    let s = SqliteDriver.open(cfg(&path, false)).await.unwrap();
    let text = "select id, quote(t), quote(b), quote(r), quote(n), quote(big), quote(bo), quote(j), typeof(r), typeof(n), typeof(bo), typeof(big) from vuelta order by id";
    crate::modules::export::testing::round_trip(s, "", &["vuelta"], "id", text).await;
    let _ = std::fs::remove_file(&path);
}

/// Lo que el visor deja de necesitar no sigue corriendo en el servidor.
#[tokio::test]
async fn el_visor_para_en_el_servidor() {
    let path = sample_db("para");
    let s = SqliteDriver.open(cfg(&path, true)).await.unwrap();
    let slow = "(with recursive n(i) as (select 1 union all select i + 1 from n where i < 100000000) select count(*) from n) > 0";
    stops(s.clone(), "", "main", "orders", slow, "select 0").await;
    espera_su_turno(s, "main", "orders", "with recursive n(i) as (select 1 union all select i + 1 from n where i < 3000000) select count(*) from n").await;
    let _ = std::fs::remove_file(&path);
}

#[tokio::test]
async fn cancelar_en_cualquier_momento() {
    let path = sample_db("momento");
    let s = SqliteDriver.open(cfg(&path, true)).await.unwrap();
    para_en_cualquier_momento(s, "", "main", "orders", "(with recursive n(i) as (select 1 union all select i + 1 from n where i < 100000000) select count(*) from n) > 0").await;
    let _ = std::fs::remove_file(&path);
}
