//! Contra el MySQL de `docker/compose.yaml` (puerto 3306, base «tienda»):
//! `docker compose -f docker/compose.yaml up -d mysql` y `cargo test -- --ignored drivers::mysql`.

use std::collections::HashMap;

use tokio_util::sync::CancellationToken;

use super::MySqlDriver;
use crate::modules::explorer::dtos::TableKind;
use crate::modules::export::testing::mysql_family;
use crate::modules::query::dtos::{OrderBy, RunQueryRequest, TableDataRequest, TableFilter};
use crate::modules::query::totals::testing::{para_en_cualquier_momento, stops, total};
use crate::modules::shared::db_message::Severity;
use crate::modules::shared::ports::{ConnectConfig, DbDriver, SslSettings};

pub(super) fn cfg() -> ConnectConfig {
    ConnectConfig {
        engine: "mysql".into(),
        host: "127.0.0.1".into(),
        port: 3306,
        database: "tienda".into(),
        user: "dev".into(),
        auth_method: "password".into(),
        secrets: HashMap::from([("password".into(), "dev123".into())]),
        ssl: SslSettings { mode: "preferred".into(), reject_unauthorized: true, ..Default::default() },
        ..Default::default()
    }
}

pub(super) fn run(sql: &str, limit: Option<u64>) -> RunQueryRequest {
    RunQueryRequest { database: String::new(), sql: sql.into(), limit, offset: 0, timeout_sec: None }
}

#[tokio::test]
#[ignore]
async fn prueba_y_explora() {
    let info = MySqlDriver.test(&cfg()).await.unwrap();
    assert!(info.version.starts_with("MySQL 8"), "{}", info.version);

    let mut bad = cfg();
    bad.secrets.insert("password".into(), "mala".into());
    let err = MySqlDriver.test(&bad).await.err().unwrap();
    assert_eq!(err.code.as_deref(), Some("1045"), "{}", err.message);

    let s = MySqlDriver.open(cfg()).await.unwrap();
    let dbs = s.list_databases().await.unwrap();
    assert!(dbs.iter().any(|d| d.name == "tienda") && !dbs.iter().any(|d| d.name == "mysql"), "{dbs:?}");
    assert_eq!(s.list_schemas("tienda").await.unwrap()[0].name, "tienda");
    let tables = s.list_tables("tienda", "tienda").await.unwrap();
    assert!(tables.iter().any(|t| t.name == "paid_orders" && t.kind == TableKind::View));
    assert_eq!(tables.iter().find(|t| t.name == "customers").unwrap().comment.as_deref(), Some("Clientes de la tienda"));

    let d = s.table_details("tienda", "tienda", "orders").await.unwrap();
    assert!(d.summary.estimated_rows > 10_000, "{}", d.summary.estimated_rows);
    let customer = d.columns.iter().find(|c| c.name == "customer_id").unwrap();
    assert_eq!(customer.foreign_key.as_ref().map(|f| f.table.as_str()), Some("customers"));
    assert_eq!(d.columns[0].default_value.as_deref(), Some("auto_increment"));
    assert!(d.relations_in.iter().any(|r| r.from_table == "tienda.order_items"));
    assert!(d.relations_out.iter().any(|r| r.to_table == "tienda.customers" && r.constraint_name == "orders_customer_fk"));
    assert!(d.indexes.iter().any(|i| i.is_primary && i.columns == ["id"]));
    assert!(d.indexes.iter().any(|i| i.name == "orders_customer_idx" && !i.is_unique));

    let ddl = s.table_ddl("tienda", "tienda", "products").await.unwrap();
    assert!(ddl.starts_with("CREATE TABLE `products`") && ddl.contains("products_category_idx"), "{ddl}");
    let f = s.list_functions("tienda", "tienda").await.unwrap();
    let total = f.iter().find(|f| f.name == "customer_total").unwrap();
    assert_eq!((total.arguments.as_str(), total.return_type.as_str()), ("cid int", "decimal(12,2)"));
}

#[tokio::test]
#[ignore]
async fn ejecuta_con_tipos_limite_y_errores() {
    let s = MySqlDriver.open(cfg()).await.unwrap();
    let res = s
        .run(
            &run(
                "select 1, 12.50, 'a', JSON_OBJECT('x', 1), CAST('2024-01-02 03:04:05.5' AS DATETIME(1)), \
                 CAST('-26:03:04' AS TIME), b'101', 18446744073709551615, null;\n\
                 select * from orders;\n\
                 select id, name, in_stock from products order by id limit 2",
                Some(100),
            ),
            CancellationToken::new(),
        )
        .await
        .unwrap();
    assert_eq!(
        serde_json::to_string(&res[0].rows[0]).unwrap(),
        r#"[1,"12.50","a",{"x":1},"2024-01-02 03:04:05.5","-26:03:04","(binario 1 B)","18446744073709551615",null]"#
    );
    assert_eq!(res[1].rows.len(), 100);
    assert!(res[1].truncated);
    assert_eq!(res[1].statement, "select * from orders");
    // LIMIT propio: se respeta y no se marca como recortado.
    assert_eq!((res[2].rows.len(), res[2].truncated), (2, false));
    // Columna BIT(1) real (el literal b'101' de arriba es una cadena binaria, no un BIT).
    assert_eq!((res[2].columns[2].data_type.as_str(), &res[2].rows[0][2]), ("bit", &serde_json::json!(1)));

    // «Cargar más»: la segunda página empieza donde acabó la primera.
    let page = s
        .run(&RunQueryRequest { offset: 100, ..run("select id from orders order by id", Some(10)) }, CancellationToken::new())
        .await
        .unwrap();
    assert_eq!(page[0].rows[0][0], serde_json::json!(101));

    let err = s.run(&run("select 1;\nselect * from nada", Some(10)), CancellationToken::new()).await.err().unwrap();
    assert_eq!((err.code.as_deref(), err.line), (Some("1146"), Some(2)));
    let db = err.db.unwrap();
    assert_eq!((db.engine.as_str(), db.table.as_deref()), ("mysql", Some("nada")));

    // Error de sintaxis: línea y columna del fragmento que señala MySQL.
    let err = s.run(&run("select 1;\nselect *\n  fromm orders", Some(10)), CancellationToken::new()).await.err().unwrap();
    assert_eq!((err.code.as_deref(), err.line, err.position), (Some("1064"), Some(3), Some(3)), "{}", err.message);
}

#[tokio::test]
#[ignore]
async fn cancela_y_respeta_solo_lectura() {
    let s = MySqlDriver.open(cfg()).await.unwrap();
    let cancel = CancellationToken::new();
    let c2 = cancel.clone();
    tokio::spawn(async move {
        tokio::time::sleep(std::time::Duration::from_millis(300)).await;
        c2.cancel();
    });
    let started = std::time::Instant::now();
    let err = s.run(&run("select sleep(10)", None), cancel).await;
    // SLEEP interrumpido devuelve 1 en vez de error: lo importante es que para enseguida.
    assert!(started.elapsed().as_secs() < 5, "{err:?}");
    // La conexión sigue sirviendo después.
    assert!(s.run(&run("select 1", None), CancellationToken::new()).await.is_ok());

    let mut ro = cfg();
    ro.read_only = true;
    let s = MySqlDriver.open(ro).await.unwrap();
    let err = s.run(&run("delete from order_items", None), CancellationToken::new()).await.err().unwrap();
    assert_eq!(err.code.as_deref(), Some("1792"), "{}", err.message);
}

#[tokio::test]
#[ignore]
async fn datos_de_tabla_con_filtros() {
    let s = MySqlDriver.open(cfg()).await.unwrap();
    let req = TableDataRequest {
        database: "tienda".into(),
        schema: "tienda".into(),
        table: "orders".into(),
        filters: vec![
            TableFilter { column: "status".into(), operator: "=".into(), value: "paid".into(), value2: None },
            TableFilter { column: "customer_id".into(), operator: "BETWEEN".into(), value: "1".into(), value2: Some("500".into()) },
        ],
        raw_where: None,
        order_by: Some(OrderBy { column: "total".into(), direction: "desc".into() }),
        limit: 50,
        offset: 0,
    };
    let data = s.table_data(&req, CancellationToken::new()).await.unwrap();
    let filtered = total(&*s, &req).await;
    assert!(filtered > 0 && filtered < 20_000, "{filtered}");
    assert!(data.result.rows.len() <= 50);
    assert!(data.result.statement.contains("`status` = 'paid'"), "{}", data.result.statement);
    assert!(data.result.statement.contains("ORDER BY `total` DESC, `id`"), "{}", data.result.statement);
    // Protocolo binario: DECIMAL como texto, fecha con milisegundos.
    let first = &data.result.rows[0];
    assert!(first[3].is_string() && first[5].as_str().is_some_and(|d| d.len() >= 19), "{first:?}");

    // Siguiente página con los mismos filtros: el total que ya se sabe no se vuelve a contar.
    let next = s.table_data(&TableDataRequest { offset: 50, ..req.clone() }, CancellationToken::new()).await.unwrap();
    assert_ne!(next.result.rows, data.result.rows);

    // Sin orden elegido: por clave primaria.
    let all = s.table_data(&TableDataRequest { filters: vec![], order_by: None, ..req.clone() }, CancellationToken::new()).await.unwrap();
    assert!(all.result.statement.contains("ORDER BY `id`"), "{}", all.result.statement);
    let ids: Vec<i64> = all.result.rows.iter().map(|r| r[0].as_i64().unwrap()).collect();
    assert!(ids.windows(2).all(|w| w[0] < w[1]) && ids[0] == 1, "{ids:?}");

    let like = TableFilter { column: "email".into(), operator: "ILIKE".into(), value: "CLIENTE1@%".into(), value2: None };
    let c = s
        .table_data(&TableDataRequest { table: "customers".into(), filters: vec![like], order_by: None, ..req }, CancellationToken::new())
        .await
        .unwrap();
    assert_eq!(c.result.rows.len(), 1);
}

#[tokio::test]
#[ignore]
async fn avisos_y_errores_estructurados() {
    let s = MySqlDriver.open(cfg()).await.unwrap();

    // Advertencias por sentencia (SHOW WARNINGS).
    let r = s.run(&run("select cast('abc' as signed);\nselect 1", Some(10)), CancellationToken::new()).await.unwrap();
    let m = &r[0].messages;
    assert_eq!(m.len(), 1, "{m:?}");
    assert_eq!((m[0].severity, m[0].code.as_deref(), m[0].engine.as_str()), (Severity::Warning, Some("1292"), "mysql"));
    assert!(r[1].messages.is_empty());

    // Los avisos previos viajan con el error.
    let e = s.run(&run("select cast('x' as signed);\nselect * from no_existe", Some(10)), CancellationToken::new()).await.err().unwrap();
    assert_eq!((e.code.as_deref(), e.notices.len()), (Some("1146"), 1));

    let e = s.run(&run("insert into categories (id, name) values (1, 'x')", None), CancellationToken::new()).await.err().unwrap();
    let db = e.db.unwrap();
    assert_eq!((db.code.as_deref(), db.table.as_deref(), db.constraint.as_deref()), (Some("1062"), Some("categories"), Some("PRIMARY")));
}

/// Cuenta filas; con `stop_after`, cancela al pasar de ese número.
pub(super) struct Counter {
    pub rows: u64,
    pub columns: usize,
    pub cancel: Option<(u64, CancellationToken)>,
}

impl crate::modules::shared::ports::RowSink for Counter {
    fn columns(&mut self, columns: &[crate::modules::query::dtos::ColumnMeta]) -> Result<(), crate::modules::shared::errors::AppError> {
        self.columns = columns.len();
        Ok(())
    }
    fn rows(&mut self, rows: Vec<Vec<serde_json::Value>>) -> Result<(), crate::modules::shared::errors::AppError> {
        self.rows += rows.len() as u64;
        if let Some((after, token)) = &self.cancel {
            if self.rows >= *after {
                token.cancel();
            }
        }
        Ok(())
    }
}

#[tokio::test]
#[ignore]
async fn lee_por_lotes_todo_el_resultado_y_cancela() {
    let s = MySqlDriver.open(cfg()).await.unwrap();
    // La tabla entera, sin el límite del editor, y la consulta exportable del visor de tabla.
    let mut all = Counter { rows: 0, columns: 0, cancel: None };
    let n = s.stream("tienda", "select * from orders", CancellationToken::new(), &mut all).await.unwrap();
    assert_eq!((n, all.rows), (20_000, 20_000));
    assert!(all.columns >= 4);

    let req = TableDataRequest {
        database: "tienda".into(),
        schema: "tienda".into(),
        table: "orders".into(),
        filters: vec![TableFilter { column: "status".into(), operator: "=".into(), value: "paid".into(), value2: None }],
        raw_where: None,
        order_by: None,
        limit: 10,
        offset: 0,
    };
    let page = s.table_data(&req, CancellationToken::new()).await.unwrap();
    assert!(!page.export_statement.contains("LIMIT"), "{}", page.export_statement);
    let mut paid = Counter { rows: 0, columns: 0, cancel: None };
    s.stream("tienda", &page.export_statement, CancellationToken::new(), &mut paid).await.unwrap();
    assert_eq!(paid.rows as i64, total(&*s, &req).await);

    let token = CancellationToken::new();
    let mut stop = Counter { rows: 0, columns: 0, cancel: Some((2_000, token.clone())) };
    let err = s.stream("tienda", "select * from orders", token, &mut stop).await.err().unwrap();
    assert_eq!(err.code.as_deref(), Some("CANCELLED"));
    assert!(stop.rows < 20_000);
    // La conexión sigue sirviendo.
    assert!(s.run(&run("select 1", None), CancellationToken::new()).await.is_ok());

    // Exportar no repite escrituras: lo que no devuelve filas no se ejecuta (ver lock_tests).
    let err = s.stream("tienda", "update orders set id = id where false", CancellationToken::new(), &mut all).await.err().unwrap();
    assert_eq!(err.code.as_deref(), Some("VALIDATION"), "{}", err.message);
}

#[tokio::test]
#[ignore]
async fn estima_recorridos_completos_sin_ejecutar() {
    let s = MySqlDriver.open(cfg()).await.unwrap();
    // Estadísticas al día (en PostgreSQL, sin ANALYZE la tabla «no tiene filas» para el planificador).
    let _ = s.run(&run("analyze table orders", None), CancellationToken::new()).await;
    let _ = s.run(&run("analyze orders", None), CancellationToken::new()).await;

    let e = s.estimate("tienda", "select * from orders where status like '%x%'").await.unwrap().unwrap();
    let scan = e.full_scans.iter().find(|f| f.table == "orders").unwrap_or_else(|| panic!("{e:?}"));
    assert!(scan.rows > 10_000.0, "{e:?}");
    assert_eq!(e.scanned_rows, e.full_scans.iter().map(|f| f.rows).sum::<f64>());

    // Por clave primaria: sin recorridos completos.
    let e = s.estimate("tienda", "select * from orders where id = 5").await.unwrap().unwrap();
    assert!(e.full_scans.is_empty(), "{e:?}");
}

fn update(table: &str, key: serde_json::Value, original: serde_json::Value, changes: serde_json::Value) -> crate::modules::editing::dtos::UpdateRowsRequest {
    crate::modules::editing::testing::update("tienda", table, key, original, changes)
}

#[tokio::test]
#[ignore]
async fn permisos_y_edicion_de_filas() {
    use crate::modules::editing::dtos::{AccessReason, InputKind};
    use crate::modules::editing::testing::{update_many, UpdateOne};
    use serde_json::json;

    let mut root_cfg = cfg();
    root_cfg.user = "root".into();
    let root = MySqlDriver.open(root_cfg).await.unwrap();
    for sql in [
        "DROP VIEW IF EXISTS nodidb_edit_v",
        "DROP TABLE IF EXISTS nodidb_edit, nodidb_edit_nopk, nodidb_opts",
        "CREATE TABLE nodidb_opts (id INT PRIMARY KEY, mood ENUM('feliz', 'triste'), status VARCHAR(10) NOT NULL CHECK (status IN ('active', 'inactive')),
                                   ok BOOLEAN, day DATE, at TIME, ts DATETIME(3), n BIGINT UNSIGNED, tags SET('a', 'b'))",
        "INSERT INTO nodidb_opts (id, mood, status) VALUES (1, 'feliz', 'active'), (2, NULL, 'inactive')",
        "CREATE TABLE nodidb_edit (id INT PRIMARY KEY, name VARCHAR(5) NOT NULL, price DECIMAL(10,2), data JSON, at DATETIME,
                                   bin VARBINARY(10), twice INT AS (id * 2), created TIMESTAMP DEFAULT CURRENT_TIMESTAMP)",
        "INSERT INTO nodidb_edit (id, name, price, data, at) VALUES (1, 'Ana', 10, '{\"x\": 1}', '2024-01-01 00:00:00'), (2, 'Luis', 3.5, NULL, NULL)",
        "CREATE VIEW nodidb_edit_v AS SELECT * FROM nodidb_edit",
        "CREATE TABLE nodidb_edit_nopk (msg TEXT)",
        "CREATE USER IF NOT EXISTS 'nodidb_ro'@'%' IDENTIFIED BY 'ro123'",
        "GRANT SELECT ON tienda.nodidb_edit TO 'nodidb_ro'@'%'",
    ] {
        root.run(&run(sql, None), CancellationToken::new()).await.unwrap();
    }

    let s = MySqlDriver.open(cfg()).await.unwrap();
    let conn = s.connection_access("").await.unwrap();
    assert!(conn.writable && conn.user.as_deref().is_some_and(|u| u.starts_with("dev@")), "{conn:?}");
    let a = s.table_access("", "tienda", "nodidb_edit").await.unwrap();
    assert!(a.editable, "{a:?}");
    assert_eq!(a.key_columns, ["id"]);
    // La de valor por defecto (DEFAULT_GENERATED) sí se puede escribir.
    assert_eq!(a.read_only_columns, ["bin", "twice"]);
    assert_eq!(s.table_access("", "tienda", "nodidb_edit_v").await.unwrap().reason, Some(AccessReason::NotATable));
    assert_eq!(s.table_access("", "tienda", "nodidb_edit_nopk").await.unwrap().reason, Some(AccessReason::NoPrimaryKey));
    assert!(s.table_access("", "tienda", "no_existe").await.is_err());

    let mut ro_cfg = cfg();
    ro_cfg.read_only = true;
    let ro = MySqlDriver.open(ro_cfg).await.unwrap();
    assert_eq!(ro.connection_access("").await.unwrap().reason, Some(AccessReason::ReadOnlySetting));
    let mut user_cfg = cfg();
    user_cfg.user = "nodidb_ro".into();
    user_cfg.secrets.insert("password".into(), "ro123".into());
    let limited = MySqlDriver.open(user_cfg).await.unwrap();
    assert_eq!(limited.table_access("", "tienda", "nodidb_edit").await.unwrap().reason, Some(AccessReason::NoPrivileges));

    let r = s
        .update_row(&update(
            "nodidb_edit",
            json!({ "id": 1 }),
            json!({ "name": "Ana", "price": "10.00", "data": { "x": 1 }, "at": "2024-01-01 00:00:00" }),
            json!({ "name": "Eva", "price": "12.5", "data": "{\"y\": [1, 2]}", "at": "2024-02-03 04:05:06" }),
        ))
        .await
        .unwrap();
    let get = |name: &str| r.row[r.columns.iter().position(|c| c.name == name).unwrap()].clone();
    assert_eq!(get("name"), json!("Eva"));
    assert_eq!(get("price"), json!("12.50"));
    assert_eq!(get("data"), json!({ "y": [1, 2] }));
    assert_eq!(get("at"), json!("2024-02-03 04:05:06"));
    assert!(r.statement.starts_with("UPDATE `tienda`.`nodidb_edit`\nSET `name` = 'Eva'"), "{}", r.statement);

    // Guardar el mismo valor no es un error (MySQL cuenta 0 filas «cambiadas»).
    s.update_row(&update("nodidb_edit", json!({ "id": 1 }), json!({ "name": "Eva" }), json!({ "name": "Eva" }))).await.unwrap();

    let err = s.update_row(&update("nodidb_edit", json!({ "id": 1 }), json!({ "name": "Ana" }), json!({ "name": "Bea" }))).await.unwrap_err();
    assert_eq!(err.code.as_deref(), Some("CONFLICT"));
    let err = s.update_row(&update("nodidb_edit", json!({ "id": 99 }), json!({ "name": "x" }), json!({ "name": "y" }))).await.unwrap_err();
    assert_eq!(err.code.as_deref(), Some("ROW_NOT_FOUND"));
    let err = s.update_row(&update("nodidb_edit", json!({ "id": 2 }), json!({ "name": "Luis" }), json!({ "name": "Demasiado" }))).await.unwrap_err();
    assert_eq!(err.code.as_deref(), Some("1406"), "{}", err.message);
    let err = s.update_row(&update("nodidb_edit", json!({ "id": 2 }), json!({ "name": "Luis" }), json!({ "name": null }))).await.unwrap_err();
    assert_eq!(err.code.as_deref(), Some("1048"), "{}", err.message);
    let err = limited.update_row(&update("nodidb_edit", json!({ "id": 2 }), json!({ "name": "Luis" }), json!({ "name": "Leo" }))).await.unwrap_err();
    assert_eq!(err.code.as_deref(), Some("READ_ONLY"));

    let r = s.update_row(&update("nodidb_edit", json!({ "id": 2 }), json!({ "id": 2 }), json!({ "id": "20" }))).await.unwrap();
    assert_eq!(r.row[0], json!(20));
    assert_eq!(r.row[r.columns.iter().position(|c| c.name == "twice").unwrap()], json!(40));

    let check = s.run(&run("SELECT name, price FROM nodidb_edit ORDER BY id", None), CancellationToken::new()).await.unwrap();
    assert_eq!(check[0].rows, vec![vec![json!("Eva"), json!("12.50")], vec![json!("Luis"), json!("3.50")]]);
    // Editor de cada columna: ENUM, CHECK, BOOLEAN (tinyint(1)), fechas y nulos.
    let a = s.table_access("", "tienda", "nodidb_opts").await.unwrap();
    let c = |n: &str| a.columns.iter().find(|c| c.name == n).unwrap().clone();
    assert_eq!((c("mood").input, c("mood").options.unwrap()), (InputKind::Enum, vec!["feliz".to_string(), "triste".to_string()]));
    assert_eq!((c("status").input, c("status").nullable), (InputKind::Enum, false));
    assert_eq!(c("status").options.unwrap(), ["active", "inactive"]);
    assert_eq!((c("ok").input, c("ok").options.unwrap()), (InputKind::Boolean, vec!["1".to_string(), "0".to_string()]));
    let kinds: Vec<InputKind> = ["day", "at", "ts", "n", "tags"].iter().map(|n| c(n).input).collect();
    assert_eq!(kinds, [InputKind::Date, InputKind::Time, InputKind::DateTime, InputKind::Number, InputKind::Text]);

    let r = s
        .update_rows(&update_many("tienda", "nodidb_opts", vec![
            (json!({ "id": 1 }), json!({ "mood": "feliz", "ok": null }), json!({ "mood": "triste", "ok": "1" })),
            (json!({ "id": 2 }), json!({ "status": "inactive", "ts": null }), json!({ "status": "active", "ts": "2024-02-29 10:11:12.345" })),
        ]))
        .await
        .unwrap();
    assert_eq!((r.statements.len(), r.rows.len()), (2, 2));
    let err = s
        .update_rows(&update_many("tienda", "nodidb_opts", vec![
            (json!({ "id": 1 }), json!({ "mood": "triste" }), json!({ "mood": "feliz" })),
            (json!({ "id": 2 }), json!({ "status": "active" }), json!({ "status": "otro" })),
        ]))
        .await
        .unwrap_err();
    assert_eq!(err.row, Some(1), "{}", err.message);
    let check = s.run(&run("SELECT mood, ok, status, CAST(ts AS CHAR) FROM nodidb_opts ORDER BY id", None), CancellationToken::new()).await.unwrap();
    assert_eq!(check[0].rows, vec![vec![json!("triste"), json!(1), json!("active"), json!(null)], vec![json!(null), json!(null), json!("active"), json!("2024-02-29 10:11:12.345")]]);
    root.run(&run("DROP TABLE nodidb_opts", None), CancellationToken::new()).await.unwrap();

    for sql in ["DROP VIEW nodidb_edit_v", "DROP TABLE nodidb_edit, nodidb_edit_nopk", "DROP USER 'nodidb_ro'@'%'"] {
        root.run(&run(sql, None), CancellationToken::new()).await.unwrap();
    }
}

#[tokio::test]
#[ignore]
async fn anade_y_borra_filas() {
    let s = MySqlDriver.open(cfg()).await.unwrap();
    for sql in [
        "DROP TABLE IF EXISTS nodidb_notas",
        "CREATE TABLE nodidb_notas (id INT AUTO_INCREMENT PRIMARY KEY, texto VARCHAR(20) NOT NULL, creada DATETIME DEFAULT CURRENT_TIMESTAMP)",
    ] {
        s.run(&run(sql, None), CancellationToken::new()).await.unwrap();
    }
    crate::modules::editing::testing::alta_y_baja(&s, "", "tienda", "nodidb_notas", true).await;
}

/// El esquema entero de una vez (diagrama ER) da exactamente lo mismo que pedirlo tabla a tabla.
#[tokio::test]
#[ignore]
async fn esquema_entero_igual_que_tabla_a_tabla() {
    let s = MySqlDriver.open(cfg()).await.unwrap();
    let bulk = s.schema_details("tienda", "tienda").await.unwrap().unwrap();
    let tables = s.list_tables("tienda", "tienda").await.unwrap();
    assert_eq!(bulk.len(), tables.len());
    for d in &bulk {
        let one = s.table_details("tienda", "tienda", &d.summary.name).await.unwrap();
        assert_eq!(serde_json::to_value(d).unwrap(), serde_json::to_value(&one).unwrap(), "{}", d.summary.name);
    }
}

/// Una transacción que el script deja abierta se deshace y se avisa (ver `drivers::tx_tests`).
#[tokio::test]
#[ignore]
async fn transaccion_abierta_se_deshace_y_avisa() {
    let (a, b) = (MySqlDriver.open(cfg()).await.unwrap(), MySqlDriver.open(cfg()).await.unwrap());
    crate::infrastructure::drivers::tx_tests::check(a, b, "begin").await;
}

#[tokio::test]
#[ignore]
async fn una_consulta_dormida_que_pasa_del_tiempo_da_error() {
    let s = MySqlDriver.open(cfg()).await.unwrap();
    let mut req = run("SELECT SLEEP(3)", None);
    req.timeout_sec = Some(1);
    let e = s.run(&req, CancellationToken::new()).await.err().unwrap();
    assert_eq!(e.code.as_deref(), Some("TIMEOUT"), "{}", e.message);
    req.sql = "SELECT SLEEP(0.1), CAST('{\"a\": 12345678901234567890}' AS JSON), 1".into();
    let r = s.run(&req, CancellationToken::new()).await.unwrap();
    assert_eq!(r[0].rows[0][1], serde_json::json!("{\"a\": 12345678901234567890}"));
}

/// La orden de cancelar que llega cuando la consulta acaba de terminar no para a la siguiente.
#[tokio::test]
#[ignore]
async fn cancelar_al_terminar_no_para_la_siguiente() {
    let s = MySqlDriver.open(cfg()).await.unwrap();
    for i in 0..60u64 {
        let cancel = CancellationToken::new();
        let c2 = cancel.clone();
        tokio::spawn(async move {
            tokio::time::sleep(std::time::Duration::from_micros(18_000 + i * 100)).await;
            c2.cancel();
        });
        let _ = s.run(&run("select sleep(0.02)", None), cancel).await;
        let next = s.run(&run("select sleep(0.01)", None), CancellationToken::new()).await;
        assert!(next.is_ok(), "vuelta {i}: {:?}", next.err());
    }
}

/// Cambiar «Solo lectura» no espera a la consulta en marcha (el pool de MySQL sí espera al cerrarse).
#[tokio::test]
#[ignore]
async fn cambiar_de_sesion_no_espera_a_la_consulta() {
    let sessions = crate::modules::connections::sessions::SessionRegistry::default();
    let old = MySqlDriver.open(cfg()).await.unwrap();
    sessions.insert("c", old.clone(), cfg()).await;
    let running = tokio::spawn(async move { old.run(&run("select sleep(2), 7", None), CancellationToken::new()).await });
    tokio::time::sleep(std::time::Duration::from_millis(300)).await;
    let started = std::time::Instant::now();
    sessions.insert("c", MySqlDriver.open(cfg()).await.unwrap(), cfg()).await;
    assert!(started.elapsed().as_millis() < 1000, "{:?}", started.elapsed());
    // La que estaba en marcha termina bien.
    assert_eq!(running.await.unwrap().unwrap()[0].rows[0][1], serde_json::json!(7));
}

/// Exportar a SQL y volver a cargarlo deja las mismas filas.
#[tokio::test]
#[ignore]
async fn el_sql_exportado_se_puede_volver_a_cargar() {
    mysql_family(MySqlDriver.open(cfg()).await.unwrap()).await;
}

/// Lo mismo contra el MariaDB de `docker/compose.yaml` (3307), con sus tipos propios.
#[tokio::test]
#[ignore]
async fn el_sql_exportado_se_puede_volver_a_cargar_en_mariadb() {
    let s = MySqlDriver.open(ConnectConfig { engine: "mariadb".into(), port: 3307, ..cfg() }).await.unwrap();
    mysql_family(s.clone()).await;
    let exec = |sql: &'static str| {
        let s = s.clone();
        async move { s.run(&run(sql, None), CancellationToken::new()).await.unwrap() }
    };
    exec(
        "drop table if exists nodidb_vuelta_maria;
         create table nodidb_vuelta_maria (id int primary key, u uuid, i6 inet6, i4 inet4);
         insert into nodidb_vuelta_maria values (1, '61f0c404-5cb3-11e7-907b-a6006ad3dba0', '2001:db8::ff00:42:8329', '10.0.0.1'), (2, null, null, null)",
    )
    .await;
    let text = "select id, cast(u as char), cast(i6 as char), cast(i4 as char) from nodidb_vuelta_maria order by id";
    crate::modules::export::testing::round_trip(s.clone(), "", &["nodidb_vuelta_maria"], "id", text).await;
    exec("drop table nodidb_vuelta_maria").await;
}

/// Lo que el visor deja de necesitar no sigue corriendo en el servidor.
#[tokio::test]
#[ignore]
async fn el_visor_para_en_el_servidor() {
    let running = "select count(*) from information_schema.processlist where info like '%sleep(0.011)%' and id <> connection_id()";
    for (engine, port) in [("mysql", 3306), ("mariadb", 3307)] {
        let s = MySqlDriver.open(ConnectConfig { engine: engine.into(), port, ..cfg() }).await.unwrap();
        let exec = |sql: &'static str| {
            let s = s.clone();
            async move { s.run(&run(sql, None), CancellationToken::new()).await.unwrap() }
        };
        exec("create table if not exists nodidb_lenta as with recursive n(i) as (select 1 union all select i + 1 from n where i < 900) select i as id from n").await;
        stops(s.clone(), "", "tienda", "nodidb_lenta", "sleep(0.011) = 0", running).await;
        exec("drop table nodidb_lenta").await;
    }
}

#[tokio::test]
#[ignore]
async fn cancelar_en_cualquier_momento() {
    para_en_cualquier_momento(MySqlDriver.open(cfg()).await.unwrap(), "", "tienda", "orders", "sleep(0.05) = 0").await;
}
