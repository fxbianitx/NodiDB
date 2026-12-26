//! Contra el PostgreSQL de `docker/compose.yaml` (puerto 5433, base «tienda»):
//! `docker compose -f docker/compose.yaml up -d postgres` y `cargo test -- --ignored`.
//! Otra versión: el mismo servidor de ejemplo en otro puerto y `NODIDB_TEST_PG_PORT=5414 cargo test -- --ignored drivers::postgres`.

use std::collections::HashMap;

use tokio_util::sync::CancellationToken;

use super::PostgresDriver;
use crate::modules::export::testing::round_trip;
use crate::modules::query::dtos::{OrderBy, RunQueryRequest, TableDataRequest, TableFilter};
use crate::modules::query::totals::testing::{para_en_cualquier_momento, stops, total};
use crate::modules::shared::ports::{ConnectConfig, DbDriver, SslSettings};

pub(super) fn cfg() -> ConnectConfig {
    ConnectConfig {
        engine: "postgres".into(),
        host: "localhost".into(),
        port: std::env::var("NODIDB_TEST_PG_PORT").ok().and_then(|p| p.parse().ok()).unwrap_or(5433),
        database: "tienda".into(),
        user: "dev".into(),
        auth_method: "password".into(),
        secrets: HashMap::from([("password".into(), "dev123".into())]),
        ssl: SslSettings { mode: "prefer".into(), reject_unauthorized: true, ..Default::default() },
        ..Default::default()
    }
}

pub(super) fn run(sql: &str, limit: Option<u64>) -> RunQueryRequest {
    RunQueryRequest { database: String::new(), sql: sql.into(), limit, offset: 0, timeout_sec: None }
}

#[tokio::test]
#[ignore]
async fn prueba_y_explora() {
    let info = PostgresDriver.test(&cfg()).await.unwrap();
    assert!(info.version.starts_with("PostgreSQL 1"), "{}", info.version);

    let mut bad = cfg();
    bad.secrets.insert("password".into(), "mala".into());
    let err = PostgresDriver.test(&bad).await.err().unwrap();
    assert_eq!(err.code.as_deref(), Some("28P01"), "{}", err.message);

    let s = PostgresDriver.open(cfg()).await.unwrap();
    assert!(s.list_databases().await.unwrap().iter().any(|d| d.name == "tienda"));
    assert_eq!(s.list_schemas("").await.unwrap()[0].name, "public");
    let tables = s.list_tables("", "public").await.unwrap();
    assert!(tables.iter().any(|t| t.name == "paid_orders" && t.kind == crate::modules::explorer::dtos::TableKind::View));

    let d = s.table_details("", "public", "orders").await.unwrap();
    assert_eq!(d.summary.estimated_rows, 20_000);
    assert!(d.columns.iter().any(|c| c.name == "customer_id" && c.foreign_key.as_ref().map(|f| f.table.as_str()) == Some("customers")));
    assert!(d.relations_in.iter().any(|r| r.from_table == "public.order_items"));
    assert!(d.indexes.iter().any(|i| i.is_primary));

    let ddl = s.table_ddl("", "public", "products").await.unwrap();
    assert!(ddl.contains("CREATE TABLE public.products") && ddl.contains("CREATE INDEX products_category_idx"), "{ddl}");
    assert!(s.list_functions("", "public").await.unwrap().iter().any(|f| f.name == "customer_total"));
}

#[tokio::test]
#[ignore]
async fn ejecuta_con_tipos_limite_y_errores() {
    let s = PostgresDriver.open(cfg()).await.unwrap();
    let res = s
        .run(
            &run(
                "select 1::int, 12.50::numeric, 'a'::text, true, '{\"x\":1}'::jsonb, array[1,2], interval '1 day 02:00', \
                 '10.0.0.1'::inet, 'paid'::order_status, null::int; select * from orders",
                Some(100),
            ),
            CancellationToken::new(),
        )
        .await
        .unwrap();
    assert_eq!(
        serde_json::to_string(&res[0].rows[0]).unwrap(),
        r#"[1,"12.50","a",true,{"x":1},[1,2],"1 day 02:00:00","10.0.0.1","paid",null]"#
    );
    assert_eq!(res[1].rows.len(), 100);
    assert!(res[1].truncated);

    let err = s.run(&run("select 1;\nselect * from nada", Some(10)), CancellationToken::new()).await.err().unwrap();
    assert_eq!((err.code.as_deref(), err.line, err.position), (Some("42P01"), Some(2), Some(15)));
}

#[tokio::test]
#[ignore]
async fn cancela_y_respeta_solo_lectura() {
    let s = PostgresDriver.open(cfg()).await.unwrap();
    let cancel = CancellationToken::new();
    let c2 = cancel.clone();
    tokio::spawn(async move {
        tokio::time::sleep(std::time::Duration::from_millis(300)).await;
        c2.cancel();
    });
    let err = s.run(&run("select pg_sleep(10)", None), cancel).await.err().unwrap();
    assert_eq!(err.code.as_deref(), Some("57014"));

    let mut ro = cfg();
    ro.read_only = true;
    let s = PostgresDriver.open(ro).await.unwrap();
    let err = s.run(&run("delete from order_items", None), CancellationToken::new()).await.err().unwrap();
    assert_eq!(err.code.as_deref(), Some("25006"), "{}", err.message);
}

#[tokio::test]
#[ignore]
async fn datos_de_tabla_con_filtros() {
    let s = PostgresDriver.open(cfg()).await.unwrap();
    let req = TableDataRequest {
        database: String::new(),
        schema: "public".into(),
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
    assert!(filtered > 0 && filtered < 20_000);
    assert!(data.result.rows.len() <= 50);
    assert!(data.result.statement.contains("'paid'::order_status"), "{}", data.result.statement);

    assert!(data.result.statement.contains("ORDER BY \"total\" DESC, \"id\""), "{}", data.result.statement);

    // Siguiente página con los mismos filtros: el total que ya se sabe no se vuelve a contar.
    let next = s.table_data(&TableDataRequest { offset: 50, ..req.clone() }, CancellationToken::new()).await.unwrap();
    assert_ne!(next.result.rows, data.result.rows);

    // Sin orden elegido: por clave primaria, aunque haya filas movidas por UPDATE.
    let all = s.table_data(&TableDataRequest { filters: vec![], order_by: None, ..req }, CancellationToken::new()).await.unwrap();
    assert!(all.result.statement.contains("ORDER BY \"id\""), "{}", all.result.statement);
    let ids: Vec<i64> = all.result.rows.iter().map(|r| r[0].as_i64().unwrap()).collect();
    assert!(ids.windows(2).all(|w| w[0] < w[1]) && ids[0] == 1, "{ids:?}");
}

#[tokio::test]
#[ignore]
async fn avisos_y_errores_estructurados() {
    use crate::modules::shared::db_message::Severity;
    let s = PostgresDriver.open(cfg()).await.unwrap();

    // Avisos por sentencia: RAISE NOTICE / WARNING dentro de un DO.
    let sql = "DO $$ BEGIN RAISE NOTICE 'hola %', 1; RAISE WARNING 'cuidado' USING HINT = 'revisa'; END $$;\nselect 1";
    let r = s.run(&run(sql, Some(10)), CancellationToken::new()).await.unwrap();
    let m = &r[0].messages;
    assert_eq!(m.len(), 2, "{m:?}");
    assert_eq!((m[0].severity, m[0].message.as_str(), m[0].code.as_deref()), (Severity::Notice, "hola 1", Some("00000")));
    assert_eq!((m[1].severity, m[1].hint.as_deref(), m[1].code.as_deref()), (Severity::Warning, Some("revisa"), Some("01000")));
    assert!(r[1].messages.is_empty());

    // Error con SQLSTATE, tabla y restricción; los avisos previos viajan con el error.
    let sql = "DO $$ BEGIN RAISE NOTICE 'antes'; END $$;\nselect * from no_existe";
    let e = s.run(&run(sql, Some(10)), CancellationToken::new()).await.err().unwrap();
    let db = e.db.as_ref().unwrap();
    assert_eq!((db.code.as_deref(), db.severity, db.engine.as_str()), (Some("42P01"), Severity::Error, "postgres"));
    assert_eq!(e.notices.len(), 1);
    assert_eq!(e.line, Some(2));

    let e = s.run(&run("insert into categories (id, name) values (1, 'x')", None), CancellationToken::new()).await.err().unwrap();
    let db = e.db.unwrap();
    // Conexión de solo lectura por defecto en los tests? Si no, es una violación de unicidad.
    assert!(matches!(db.code.as_deref(), Some("23505") | Some("25006")), "{db:?}");
    if db.code.as_deref() == Some("23505") {
        assert_eq!((db.table.as_deref(), db.constraint.as_deref()), (Some("categories"), Some("categories_pkey")));
        assert!(db.detail.is_some());
    }
}

/// Cuenta filas; con `stop_after`, cancela al pasar de ese número.
struct Counter {
    rows: u64,
    columns: usize,
    cancel: Option<(u64, CancellationToken)>,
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
    let s = PostgresDriver.open(cfg()).await.unwrap();
    // La tabla entera, sin el límite del editor, y la consulta exportable del visor de tabla.
    let mut all = Counter { rows: 0, columns: 0, cancel: None };
    let n = s.stream("tienda", "select * from orders", CancellationToken::new(), &mut all).await.unwrap();
    assert_eq!((n, all.rows), (20_000, 20_000));
    assert!(all.columns >= 4);
    // Con una columna que el servidor no da en binario (`aclitem`).
    let mut acl = Counter { rows: 0, columns: 0, cancel: None };
    s.stream("tienda", "select relacl, relname from pg_class; -- fin", CancellationToken::new(), &mut acl).await.unwrap();
    assert!(acl.rows > 100 && acl.columns == 2);

    let req = TableDataRequest {
        database: "tienda".into(),
        schema: "public".into(),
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

    let err = s.stream("tienda", "update orders set id = id where false", CancellationToken::new(), &mut all).await.err().unwrap();
    assert_eq!(err.code.as_deref(), Some("VALIDATION"));
    // Exportar no repite escrituras: va en una transacción de solo lectura (25006).
    let err = s.stream("tienda", "insert into categories (id, name) values (999, 'x') returning id", CancellationToken::new(), &mut all).await.err().unwrap();
    assert_eq!(err.code.as_deref(), Some("25006"), "{}", err.message);
}

#[tokio::test]
#[ignore]
async fn estima_recorridos_completos_sin_ejecutar() {
    let s = PostgresDriver.open(cfg()).await.unwrap();
    // Estadísticas al día (en PostgreSQL, sin ANALYZE la tabla «no tiene filas» para el planificador).
    let _ = s.run(&run("analyze table orders", None), CancellationToken::new()).await;
    let _ = s.run(&run("analyze orders", None), CancellationToken::new()).await;

    let e = s.estimate("tienda", "select * from orders where status::text like '%x%'").await.unwrap().unwrap();
    let scan = e.full_scans.iter().find(|f| f.table == "public.orders").unwrap_or_else(|| panic!("{e:?}"));
    assert!(scan.rows > 10_000.0, "{e:?}");
    assert_eq!(e.scanned_rows, e.full_scans.iter().map(|f| f.rows).sum::<f64>());

    // Por clave primaria: sin recorridos completos.
    let e = s.estimate("tienda", "select * from orders where id = 5").await.unwrap().unwrap();
    assert!(e.full_scans.is_empty(), "{e:?}");
}

fn update(table: &str, key: serde_json::Value, original: serde_json::Value, changes: serde_json::Value) -> crate::modules::editing::dtos::UpdateRowsRequest {
    crate::modules::editing::testing::update("public", table, key, original, changes)
}

#[tokio::test]
#[ignore]
async fn permisos_y_edicion_de_filas() {
    use crate::modules::editing::dtos::{AccessReason, InputKind};
    use crate::modules::editing::testing::{update_many, UpdateOne};
    use serde_json::json;

    let s = PostgresDriver.open(cfg()).await.unwrap();
    s.run(
        &run(
            "DROP TABLE IF EXISTS nodidb_edit CASCADE;
             CREATE TABLE nodidb_edit (id int PRIMARY KEY, name varchar(5) NOT NULL, price numeric(10,2), tags text[], data jsonb,
                                       at timestamptz, twice int GENERATED ALWAYS AS (id * 2) STORED);
             INSERT INTO nodidb_edit (id, name, price, tags, data, at) VALUES (1, 'Ana', 10, '{a,b}', '{\"x\":1}', '2024-01-01 00:00:00+00'), (2, 'Luis', 3.5, NULL, NULL, NULL);
             CREATE VIEW nodidb_edit_v AS SELECT * FROM nodidb_edit;
             CREATE TABLE IF NOT EXISTS nodidb_edit_nopk (msg text);
             DROP TABLE IF EXISTS nodidb_opts; DROP TYPE IF EXISTS nodidb_mood;
             CREATE TYPE nodidb_mood AS ENUM ('feliz', 'triste');
             CREATE TABLE nodidb_opts (id int PRIMARY KEY, mood nodidb_mood, status varchar(10) NOT NULL CHECK (status IN ('active', 'inactive')),
                                       ok boolean, day date, at time, ts timestamp, tz timestamptz, n bigint, place point, span interval);
             INSERT INTO nodidb_opts (id, mood, status) VALUES (1, 'feliz', 'active'), (2, NULL, 'inactive');
             DO $$ BEGIN
               IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'nodidb_ro') THEN CREATE ROLE nodidb_ro LOGIN PASSWORD 'ro123'; END IF;
             END $$;
             GRANT SELECT ON nodidb_edit TO nodidb_ro;",
            None,
        ),
        CancellationToken::new(),
    )
    .await
    .unwrap();

    let conn = s.connection_access("").await.unwrap();
    assert!(conn.writable && conn.user.as_deref() == Some("dev"), "{conn:?}");
    let a = s.table_access("", "public", "nodidb_edit").await.unwrap();
    assert!(a.editable, "{a:?}");
    assert_eq!(a.key_columns, ["id"]);
    assert_eq!(a.read_only_columns, ["tags", "twice"]);
    assert_eq!(s.table_access("", "public", "nodidb_edit_v").await.unwrap().reason, Some(AccessReason::NotATable));
    assert_eq!(s.table_access("", "public", "nodidb_edit_nopk").await.unwrap().reason, Some(AccessReason::NoPrimaryKey));
    assert_eq!(s.table_access("", "public", "no_existe").await.unwrap_err().code.as_deref(), Some("42P01"));

    // Solo lectura en la conexión.
    let mut ro_cfg = cfg();
    ro_cfg.read_only = true;
    let ro = PostgresDriver.open(ro_cfg).await.unwrap();
    assert_eq!(ro.connection_access("").await.unwrap().reason, Some(AccessReason::ReadOnlySetting));
    // Usuario sin UPDATE.
    let mut user_cfg = cfg();
    user_cfg.user = "nodidb_ro".into();
    user_cfg.secrets.insert("password".into(), "ro123".into());
    let limited = PostgresDriver.open(user_cfg).await.unwrap();
    assert_eq!(limited.table_access("", "public", "nodidb_edit").await.unwrap().reason, Some(AccessReason::NoPrivileges));
    let err = limited.update_row(&update("nodidb_edit", json!({ "id": 1 }), json!({ "name": "Ana" }), json!({ "name": "Eva" }))).await.unwrap_err();
    assert_eq!(err.code.as_deref(), Some("READ_ONLY"));

    // Varios tipos a la vez: texto, NUMERIC, JSONB, fecha con zona y NULL.
    let r = s
        .update_row(&update(
            "nodidb_edit",
            json!({ "id": 1 }),
            json!({ "name": "Ana", "price": "10.00", "data": { "x": 1 }, "at": "2024-01-01T00:00:00Z" }),
            json!({ "name": "Eva", "price": "12.5", "data": "{\"y\": [1, 2]}", "at": "2024-02-03 04:05:06+00" }),
        ))
        .await
        .unwrap();
    let get = |name: &str| r.row[r.columns.iter().position(|c| c.name == name).unwrap()].clone();
    assert_eq!(get("name"), json!("Eva"));
    assert_eq!(get("price"), json!("12.50"));
    assert_eq!(get("data"), json!({ "y": [1, 2] }));
    assert_eq!(get("at"), json!("2024-02-03T04:05:06Z"));
    assert!(r.statement.starts_with("UPDATE \"public\".\"nodidb_edit\"\nSET \"name\" = 'Eva'"), "{}", r.statement);

    // Conflicto, fila inexistente, valor demasiado largo y tipo inválido: no se escribe nada.
    let err = s.update_row(&update("nodidb_edit", json!({ "id": 1 }), json!({ "name": "Ana" }), json!({ "name": "Bea" }))).await.unwrap_err();
    assert_eq!(err.code.as_deref(), Some("CONFLICT"));
    let err = s.update_row(&update("nodidb_edit", json!({ "id": 99 }), json!({ "name": "x" }), json!({ "name": "y" }))).await.unwrap_err();
    assert_eq!(err.code.as_deref(), Some("ROW_NOT_FOUND"));
    let err = s.update_row(&update("nodidb_edit", json!({ "id": 2 }), json!({ "name": "Luis" }), json!({ "name": "Demasiado" }))).await.unwrap_err();
    assert_eq!(err.code.as_deref(), Some("22001"), "{}", err.message);
    let err = s.update_row(&update("nodidb_edit", json!({ "id": 2 }), json!({ "price": "3.50" }), json!({ "price": "abc" }))).await.unwrap_err();
    assert_eq!(err.code.as_deref(), Some("22P02"), "{}", err.message);
    let err = s.update_row(&update("nodidb_edit", json!({ "id": 2 }), json!({ "name": "Luis" }), json!({ "name": null }))).await.unwrap_err();
    assert_eq!(err.code.as_deref(), Some("23502"), "{}", err.message);

    // Cambiar la clave: RETURNING trae la fila nueva (con la columna generada recalculada).
    let r = s.update_row(&update("nodidb_edit", json!({ "id": 2 }), json!({ "id": 2 }), json!({ "id": "20" }))).await.unwrap();
    assert_eq!(r.row[0], json!(20));
    assert_eq!(r.row[r.columns.iter().position(|c| c.name == "twice").unwrap()], json!(40));

    let check = s.run(&run("SELECT name, price::text FROM nodidb_edit ORDER BY id", None), CancellationToken::new()).await.unwrap();
    assert_eq!(check[0].rows, vec![vec![json!("Eva"), json!("12.50")], vec![json!("Luis"), json!("3.50")]]);
    // Editor de cada columna: ENUM, CHECK, booleano, fechas y nulos.
    let a = s.table_access("", "public", "nodidb_opts").await.unwrap();
    let c = |n: &str| a.columns.iter().find(|c| c.name == n).unwrap().clone();
    assert_eq!((c("mood").input, c("mood").options.unwrap()), (InputKind::Enum, vec!["feliz".to_string(), "triste".to_string()]));
    assert_eq!((c("status").input, c("status").nullable), (InputKind::Enum, false));
    assert_eq!(c("status").options.unwrap(), ["active", "inactive"]);
    assert_eq!((c("ok").input, c("ok").options.unwrap()), (InputKind::Boolean, vec!["true".to_string(), "false".to_string()]));
    let kinds: Vec<InputKind> = ["day", "at", "ts", "tz", "n", "place", "span"].iter().map(|n| c(n).input).collect();
    assert_eq!(kinds, [InputKind::Date, InputKind::Time, InputKind::DateTime, InputKind::DateTimeTz, InputKind::Number, InputKind::Text, InputKind::Text]);

    // Varias filas: todas o ninguna, y el error dice cuál falló.
    let r = s
        .update_rows(&update_many("public", "nodidb_opts", vec![
            (json!({ "id": 1 }), json!({ "mood": "feliz", "ok": null }), json!({ "mood": "triste", "ok": "true" })),
            (json!({ "id": 2 }), json!({ "status": "inactive", "day": null }), json!({ "status": "active", "day": "2024-02-29" })),
        ]))
        .await
        .unwrap();
    assert_eq!(r.statements.len(), 2);
    assert_eq!(r.rows.len(), 2);
    let err = s
        .update_rows(&update_many("public", "nodidb_opts", vec![
            (json!({ "id": 1 }), json!({ "mood": "triste" }), json!({ "mood": "feliz" })),
            (json!({ "id": 2 }), json!({ "status": "active" }), json!({ "status": "otro" })),
        ]))
        .await
        .unwrap_err();
    assert_eq!((err.code.as_deref(), err.row), (Some("23514"), Some(1)), "{}", err.message);
    let check = s.run(&run("SELECT mood::text, ok, status, day::text FROM nodidb_opts ORDER BY id", None), CancellationToken::new()).await.unwrap();
    assert_eq!(check[0].rows, vec![vec![json!("triste"), json!(true), json!("active"), json!(null)], vec![json!(null), json!(null), json!("active"), json!("2024-02-29")]]);
    s.run(&run("DROP TABLE nodidb_opts; DROP TYPE nodidb_mood;", None), CancellationToken::new()).await.unwrap();

    s.run(&run("DROP TABLE nodidb_edit CASCADE; DROP TABLE nodidb_edit_nopk; DROP OWNED BY nodidb_ro; DROP ROLE nodidb_ro;", None), CancellationToken::new())
        .await
        .unwrap();
}

#[tokio::test]
#[ignore]
async fn anade_y_borra_filas() {
    let s = PostgresDriver.open(cfg()).await.unwrap();
    s.run(
        &run("DROP TABLE IF EXISTS nodidb_notas; CREATE TABLE nodidb_notas (id serial PRIMARY KEY, texto text NOT NULL, creada timestamptz DEFAULT now())", None),
        CancellationToken::new(),
    )
    .await
    .unwrap();
    crate::modules::editing::testing::alta_y_baja(&s, "", "public", "nodidb_notas", true).await;
}

/// Una transacción que el script deja abierta se deshace y se avisa (ver `drivers::tx_tests`).
#[tokio::test]
#[ignore]
async fn transaccion_abierta_se_deshace_y_avisa() {
    let (a, b) = (PostgresDriver.open(cfg()).await.unwrap(), PostgresDriver.open(cfg()).await.unwrap());
    crate::infrastructure::drivers::tx_tests::check(a, b, "begin").await;
}

/// `char(n)` y `bit(n)`: se guarda el valor entero, y lo que no cabe da error en lugar de recortarse.
pub(crate) async fn check_fixed_length(s: std::sync::Arc<dyn crate::modules::shared::ports::DbSession>) {
    use crate::modules::editing::testing::update;
    use serde_json::json;
    let run = |sql: &'static str| {
        let s = s.clone();
        async move { s.run(&super::tests::run(sql, None), CancellationToken::new()).await.unwrap() }
    };
    run("drop table if exists nodidb_fijo; create table nodidb_fijo (id int primary key, c char(5), b bit(8)); insert into nodidb_fijo values (1, 'ab', B'00000001')").await;
    let edit = |original: serde_json::Value, changes: serde_json::Value| {
        update("public", "nodidb_fijo", json!({ "id": 1 }), original, changes)
    };
    s.update_rows(&edit(json!({ "c": "ab   ", "b": "00000001" }), json!({ "c": "abcde", "b": "10101010" }))).await.unwrap();
    let r = run("select c::text, b::text from nodidb_fijo").await;
    assert_eq!(r[0].rows, vec![vec![json!("abcde"), json!("10101010")]]);
    assert!(s.update_rows(&edit(json!({ "c": "abcde" }), json!({ "c": "abcdef" }))).await.is_err());
    run("drop table nodidb_fijo").await;
}

#[tokio::test]
#[ignore]
async fn guarda_enteros_los_textos_de_longitud_fija() {
    check_fixed_length(PostgresDriver.open(cfg()).await.unwrap()).await;
}

async fn script(s: &std::sync::Arc<dyn crate::modules::shared::ports::DbSession>, sql: &str) -> Vec<crate::modules::query::dtos::QueryResult> {
    s.run(&run(sql, None), CancellationToken::new()).await.unwrap()
}

#[tokio::test]
#[ignore]
async fn valores_exactos_rangos_e_infinito() {
    let s = PostgresDriver.open(cfg()).await.unwrap();
    let r = script(
        &s,
        "select '{\"a\": 9007199254740993}'::jsonb, '{\"a\": 1}'::jsonb, 0.1::real, 3.4e10::real, '[1,10)'::int4range,
                '[2024-01-01 00:00, infinity)'::tsrange, 'infinity'::timestamptz, '-infinity'::date, '{[1,3),[5,9)}'::int4multirange,
                array['infinity'::timestamp], numrange(null, 5.50, '(]'), 'empty'::daterange",
    )
    .await;
    let expected = serde_json::json!([
        "{\"a\": 9007199254740993}", { "a": 1 }, 0.1, 3.4e10, "[1,10)", "[\"2024-01-01 00:00:00\",infinity)", "infinity", "-infinity",
        "{[1,3),[5,9)}", ["infinity"], "(,5.50]", "empty"
    ]);
    assert_eq!(serde_json::Value::Array(r[0].rows[0].clone()), expected);
}

#[tokio::test]
#[ignore]
async fn el_ddl_se_puede_ejecutar_en_otro_esquema_vacio() {
    let s = PostgresDriver.open(cfg()).await.unwrap();
    script(
        &s,
        "drop schema if exists nodidb_ddl cascade; create schema nodidb_ddl;
         create table nodidb_ddl.\"Pedidos\" (id serial primary key, \"n°\" bigserial, texto text default 'x');
         create sequence nodidb_ddl.suelta increment by 5 start with 100;
         create table nodidb_ddl.ventas (id int default nextval('nodidb_ddl.suelta'), dia date not null, zona text) partition by range (dia);
         create table nodidb_ddl.v2024 partition of nodidb_ddl.ventas for values from ('2024-01-01') to ('2025-01-01') partition by list (zona);
         create table nodidb_ddl.v2024_n partition of nodidb_ddl.v2024 for values in ('norte');
         create table nodidb_ddl.resto partition of nodidb_ddl.ventas default;
         create index ventas_dia on nodidb_ddl.ventas (dia)",
    )
    .await;
    let ddl = |table: &'static str| {
        let s = s.clone();
        async move { s.table_ddl("", "nodidb_ddl", table).await.unwrap() }
    };
    let (orders, sales) = (ddl("Pedidos").await, ddl("ventas").await);
    script(&s, &format!("drop schema nodidb_ddl cascade; create schema nodidb_ddl; {orders}; {sales}")).await;
    let r = script(
        &s,
        "insert into nodidb_ddl.\"Pedidos\" (texto) values ('a') returning id;
         insert into nodidb_ddl.ventas (dia, zona) values ('2024-05-05', 'norte'), ('2030-01-01', 'sur');
         select id, tableoid::regclass::text from nodidb_ddl.ventas order by id;
         select count(*)::int from pg_class c, lateral (select pg_get_indexdef(c.oid) as def offset 0) d
          where c.relnamespace = 'nodidb_ddl'::regnamespace and c.relkind in ('i', 'I') and d.def like '%(dia)%'",
    )
    .await;
    assert_eq!(r[0].rows[0][0], serde_json::json!(1));
    assert_eq!(serde_json::json!(r[2].rows), serde_json::json!([[100, "nodidb_ddl.v2024_n"], [105, "nodidb_ddl.resto"]]), "{sales}");
    assert_eq!(r[3].rows[0][0], serde_json::json!(4));
    assert_eq!((ddl("Pedidos").await, ddl("ventas").await), (orders, sales));
    script(&s, "drop schema nodidb_ddl cascade").await;
}

#[tokio::test]
#[ignore]
async fn muchas_celdas_enormes_se_recortan() {
    let s = PostgresDriver.open(cfg()).await.unwrap();
    let r = script(&s, "select repeat('x', 2000000) as t from generate_series(1, 200)").await;
    let sizes: Vec<usize> = r[0].rows.iter().map(|row| row[0].as_str().unwrap().len()).collect();
    assert_eq!((sizes.len(), sizes[0]), (200, 2_000_000));
    assert!(*sizes.last().unwrap() < 11_000 && sizes.iter().sum::<usize>() < 80_000_000, "{}", sizes.iter().sum::<usize>());
}

/// La orden de cancelar que llega cuando la consulta acaba de terminar no para a la siguiente.
#[tokio::test]
#[ignore]
async fn cancelar_al_terminar_no_para_la_siguiente() {
    let s = PostgresDriver.open(cfg()).await.unwrap();
    for i in 0..60u64 {
        let cancel = CancellationToken::new();
        let c2 = cancel.clone();
        tokio::spawn(async move {
            tokio::time::sleep(std::time::Duration::from_micros(18_000 + i * 100)).await;
            c2.cancel();
        });
        let _ = s.run(&run("select pg_sleep(0.02)", None), cancel).await;
        let next = s.run(&run("select pg_sleep(0.01)", None), CancellationToken::new()).await;
        assert!(next.is_ok(), "vuelta {i}: {:?}", next.err());
    }
}

/// Lo que cambia de una versión de PostgreSQL a otra: tipos, particiones, vistas materializadas, `MERGE` y el DDL, que
/// tiene que poder volver a ejecutarse.
#[tokio::test]
#[ignore]
async fn segun_la_version() {
    let s = PostgresDriver.open(cfg()).await.unwrap();
    let exec = |sql: String| {
        let s = s.clone();
        async move { s.run(&run(&sql, None), CancellationToken::new()).await.map_err(|e| format!("{} — {sql}", e.message)) }
    };
    let version = exec("show server_version_num".into()).await.unwrap()[0].rows[0][0].as_str().unwrap().parse::<u32>().unwrap() / 10_000;
    exec("drop schema if exists nodidb_v cascade; create schema nodidb_v".into()).await.unwrap();
    exec(
        "create type nodidb_v.estado as enum ('alta', 'baja ñ');
         create type nodidb_v.punto as (x int, y text);
         create domain nodidb_v.positivo as int check (value > 0);
         create table nodidb_v.tipos (
            id bigint generated by default as identity primary key, e nodidb_v.estado not null default 'alta', es nodidb_v.estado[],
            p nodidb_v.punto, d nodidb_v.positivo, j jsonb, js json, n int[], m text[][], r int4range, mr int4multirange, tz timestamptz,
            i interval, u uuid default gen_random_uuid(), ip inet, mac macaddr, b bytea, x xml, tv tsvector, bi bit(4),
            doble int generated always as (id * 2) stored, exclude using gist (r with &&));
         insert into nodidb_v.tipos (e, es, p, d, j, js, n, m, r, mr, tz, i, ip, mac, b, x, tv, bi) values
            ('baja ñ', '{alta}', '(1,ñ)', 5, '{\"a\":[1,2]}', '{\"b\":1}', '{1,null,3}', '{{a,b},{c,d}}', '[1,5)', '{[1,2),[5,9)}', '2024-01-02 03:04:05+00',
             '1 day 2 hours', '10.0.0.1/8', '08:00:2b:01:02:03', '\\x0102', '<a/>', 'hola:1', '1010');
         create table nodidb_v.ventas (id int not null, anio int not null, v text, primary key (id, anio)) partition by range (anio);
         create table nodidb_v.ventas_2024 partition of nodidb_v.ventas for values from (2024) to (2025);
         create table nodidb_v.ventas_otras partition of nodidb_v.ventas default partition by hash (id);
         create table nodidb_v.ventas_otras_0 partition of nodidb_v.ventas_otras for values with (modulus 1, remainder 0);
         insert into nodidb_v.ventas select g, 2023 + g % 3, 'v' || g from generate_series(1, 30) g;
         create materialized view nodidb_v.resumen as select anio, count(*) n from nodidb_v.ventas group by 1;
         create unique index on nodidb_v.resumen (anio);
         analyze nodidb_v.ventas"
            .into(),
    )
    .await
    .unwrap();
    if version >= 15 {
        exec("create table nodidb_v.unicos (a int, b int, unique nulls not distinct (a, b))".into()).await.unwrap();
    }

    // Se explora todo, y cada DDL se puede ejecutar de nuevo en otro esquema.
    let tables = s.list_tables("", "nodidb_v").await.unwrap();
    // Las particiones van dentro de su tabla, que suma lo que hay en ellas; por su nombre también se pueden abrir.
    assert!(!tables.iter().any(|t| t.name.starts_with("ventas_")), "{tables:?}");
    let parent = tables.iter().find(|t| t.name == "ventas").unwrap();
    assert!(parent.estimated_rows == 30 && parent.size_bytes > 0, "{parent:?}");
    exec("drop schema if exists nodidb_v2 cascade; create schema nodidb_v2".into()).await.unwrap();
    exec("create type nodidb_v2.estado as enum ('alta', 'baja ñ'); create type nodidb_v2.punto as (x int, y text); create domain nodidb_v2.positivo as int check (value > 0)".into()).await.unwrap();
    for partition in ["ventas_2024", "ventas_otras", "ventas_otras_0"] {
        assert_eq!(s.table_details("", "nodidb_v", partition).await.unwrap().columns.len(), 3, "{partition}");
    }
    // El DDL de `ventas` ya crea sus particiones.
    let mut order = vec!["tipos", "ventas", "resumen"];
    if version >= 15 {
        order.push("unicos");
    }
    for name in order {
        assert!(!s.table_details("", "nodidb_v", name).await.unwrap().columns.is_empty(), "{name}");
        let ddl = s.table_ddl("", "nodidb_v", name).await.unwrap();
        exec(ddl.replace("nodidb_v.", "nodidb_v2.")).await.unwrap();
        assert_eq!(s.table_ddl("", "nodidb_v2", name).await.unwrap().replace("nodidb_v2.", "nodidb_v."), ddl, "{name}");
        if version >= 15 && name == "unicos" {
            assert!(ddl.contains("NULLS NOT DISTINCT"), "{ddl}");
        }
    }

    // Visor: tipos legibles, y filtros por enum y en una tabla con particiones.
    let page = |table: &str, column: &str, value: &str| TableDataRequest {
        database: String::new(),
        schema: "nodidb_v".into(),
        table: table.into(),
        filters: vec![TableFilter { column: column.into(), operator: "=".into(), value: value.into(), value2: None }],
        raw_where: None,
        order_by: None,
        limit: 50,
        offset: 0,
    };
    let row = s.table_data(&page("tipos", "e", "baja ñ"), CancellationToken::new()).await.unwrap().result.rows.remove(0);
    let text = serde_json::to_string(&row).unwrap();
    for expected in ["baja ñ", "[1,5)", "{[1,2),[5,9)}", "10.0.0.1/8", "08:00:2b:01:02:03", "1010"] {
        assert!(text.contains(expected), "falta {expected}: {text}");
    }
    assert!(!text.contains("unknown") && !text.contains("(binario 0"), "{text}");
    assert_eq!(total(&*s, &page("ventas", "anio", "2024")).await, 10);
    assert!(s.table_access("", "nodidb_v", "ventas").await.unwrap().editable);
    let c = s.table_data(&TableDataRequest { filters: Vec::new(), ..page("ventas", "", "") }, CancellationToken::new()).await.unwrap();
    assert_eq!(c.result.rows.len(), 30);

    // MERGE existe desde la 15 y devuelve filas desde la 17. En solo lectura, nunca escribe.
    let merge = "merge into nodidb_v.ventas t using (values (1, 2024, 'nuevo')) n(id, anio, v) on t.id = n.id and t.anio = n.anio when matched then update set v = n.v";
    if version >= 15 {
        assert_eq!(exec(merge.into()).await.unwrap()[0].rows_affected, Some(1));
        let mut ro = cfg();
        ro.read_only = true;
        let ro = PostgresDriver.open(ro).await.unwrap();
        assert_eq!(ro.run(&run(merge, None), CancellationToken::new()).await.err().unwrap().code.as_deref(), Some("25006"));
    } else {
        assert!(exec(merge.into()).await.is_err());
    }
    if version >= 17 {
        let returned = exec(format!("{merge} returning merge_action(), t.v")).await.unwrap();
        assert_eq!(returned[0].rows, vec![vec![serde_json::json!("UPDATE"), serde_json::json!("nuevo")]]);
        // Dentro de una transacción del usuario también, y sin confirmarla.
        let r = exec(format!("begin; {merge} returning t.v; rollback")).await.unwrap();
        assert!(r.iter().any(|r| r.rows.len() == 1), "{r:?}");
        let r = exec("select * from json_table('[{\"a\":1},{\"a\":2}]', '$[*]' columns (a int path '$.a'))".into()).await.unwrap();
        assert_eq!(r[0].rows.len(), 2);
    }
    assert!(s.estimate("", "select * from nodidb_v.ventas where v = 'x'").await.unwrap().is_some());
    exec("drop schema nodidb_v cascade; drop schema nodidb_v2 cascade".into()).await.unwrap();
}

/// Los tipos menos comunes se ven (y se exportan) igual que los escribe el servidor.
#[tokio::test]
#[ignore]
async fn tipos_menos_comunes_como_el_servidor() {
    let s = PostgresDriver.open(cfg()).await.unwrap();
    let exec = |sql: String| {
        let s = s.clone();
        async move { s.run(&run(&sql, None), CancellationToken::new()).await.map_err(|e| format!("{} — {sql}", e.message)) }
    };
    exec("drop schema if exists nodidb_t cascade; create schema nodidb_t; create extension if not exists hstore schema nodidb_t; create extension if not exists ltree schema nodidb_t".into()).await.unwrap();
    exec("create type nodidb_t.punto as (x int, y text, b bool, n int[], f bytea); create type nodidb_t.fuera as (p nodidb_t.punto, t text[])".into()).await.unwrap();
    let mut wrong = Vec::new();
    for value in [
        "'08:00:2b:01:02:03'::macaddr",
        "'08:00:2b:01:02:03:04:05'::macaddr8",
        "$$'hola':1A,2 'it''s':3B 'sin' 'a\\\\b':4C$$::tsvector",
        "to_tsvector('spanish', 'Los gatos corren y corren')",
        "$$'a' & ('b' | !'c':*AB) & !('d' <-> 'e' <3> 'f')$$::tsquery",
        "$$'a' <-> ('b' <-> 'c')$$::tsquery",
        "$$('a' | 'b') & 'c' | 'd'$$::tsquery",
        "''::tsquery",
        "point(1.5, -2)",
        "point(1e20, 1.5e-7)",
        "'[(1,2),(3,4)]'::lseg",
        "'(3,4),(1,2)'::box",
        "'{1,2,3}'::line",
        "'<(1,2),3.25>'::circle",
        "'((0,0),(1,1),(2,0))'::polygon",
        "'[(0,0),(1,1)]'::path",
        "'((0,0),(1,1))'::path",
        "'16/B374D848'::pg_lsn",
        "'(7,3)'::tid",
        "'4294967295'::xid",
        "'18446744073709551615'::xid8",
        "'$.a[*] ? (@.b > 1)'::jsonpath",
        "$$a=>1, \"b c\"=>NULL, d=>\"x\"\"$$::text",
        "$$a=>1, \"b c\"=>NULL, d=>\"x\\\"y\"$$::nodidb_t.hstore",
        "'uno.dos.tres'::nodidb_t.ltree",
        "row(1, 'dos palabras', true, '{1,null,3}', '\\x0102')::nodidb_t.punto",
        "row(null, '', false, '{}', null)::nodidb_t.punto",
        "row(1, 'a\"b\\c,(d)', null, '{{1,2},{3,4}}', '\\x')::nodidb_t.punto",
        "row(row(1, 'ñ', true, null, null), array['a b', 'null', null, 'c\"d', '', 'x'])::nodidb_t.fuera",
        "row(1, 'a'::text, 2.50::numeric, true)",
        "(select relacl from pg_class where relacl is not null limit 1)",
    ] {
        match exec(format!("select v, v::text from (select {value}) q(v)")).await {
            Ok(r) if r[0].rows[0][0] == r[0].rows[0][1] => {}
            Ok(r) => wrong.push(format!("{value}\n   sale {}\n   era  {}", r[0].rows[0][0], r[0].rows[0][1])),
            Err(e) => wrong.push(e),
        }
    }
    // Las tablas del propio servidor con permisos: en el editor (también en una transacción abierta) y en el visor.
    for table in ["pg_class", "pg_namespace", "pg_proc", "pg_type", "pg_database", "pg_attribute", "pg_language", "pg_init_privs", "pg_tablespace"] {
        for sql in [format!("select * from pg_catalog.{table} -- fin"), format!("begin; select * from pg_catalog.{table}; rollback")] {
            if let Err(e) = exec(sql).await {
                wrong.push(e);
            }
        }
        let page = TableDataRequest {
            database: String::new(), schema: "pg_catalog".into(), table: table.into(), filters: Vec::new(), raw_where: None, order_by: None,
            limit: 5, offset: 0,
        };
        if let Err(e) = s.table_data(&page, CancellationToken::new()).await {
            wrong.push(format!("{table}: {}", e.message));
        }
    }
    let r = exec("select relacl, relname, relacl from pg_class where relname = 'pg_class' order by relname".into()).await.unwrap();
    assert_eq!((r[0].columns[0].name.as_str(), r[0].columns[0].data_type.as_str()), ("relacl", "aclitem[]"));
    assert!(r[0].rows[0][2].as_str().unwrap().starts_with('{'), "{:?}", r[0].rows);
    exec("drop schema nodidb_t cascade".into()).await.unwrap();
    assert!(wrong.is_empty(), "\n{}", wrong.join("\n"));
}

/// Otra sesión crea y borra tablas mientras se explora: ni se cae ni da error.
#[tokio::test]
#[ignore]
async fn explora_mientras_otra_sesion_borra() {
    let (s, other) = (PostgresDriver.open(cfg()).await.unwrap(), PostgresDriver.open(cfg()).await.unwrap());
    let sql = "drop schema if exists nodidb_x cascade; create schema nodidb_x; create table nodidb_x.fija (id int)";
    other.run(&run(sql, None), CancellationToken::new()).await.unwrap();
    let churn = tokio::spawn(async move {
        for i in 0..300 {
            let sql = format!(
                "create table nodidb_x.t{i} (id int primary key, v text); create index on nodidb_x.t{i} (v); create view nodidb_x.v{i} as select 1 a;
                 drop view nodidb_x.v{i}; drop table nodidb_x.t{i}"
            );
            other.run(&run(&sql, None), CancellationToken::new()).await.unwrap();
        }
        other
    });
    let mut seen = 0;
    while !churn.is_finished() {
        for t in s.list_tables("", "nodidb_x").await.unwrap() {
            // Puede haberse borrado ya: vale un error, no una caída.
            let _ = s.table_ddl("", "nodidb_x", &t.name).await;
            let _ = s.table_details("", "nodidb_x", &t.name).await;
            seen += usize::from(t.name != "fija");
        }
    }
    assert!(seen > 0);
    churn.await.unwrap().run(&run("drop schema nodidb_x cascade", None), CancellationToken::new()).await.unwrap();
}

/// Exportar a SQL y volver a cargarlo deja las mismas filas, también con listas y compuestos.
#[tokio::test]
#[ignore]
async fn el_sql_exportado_se_puede_volver_a_cargar() {
    let s = PostgresDriver.open(cfg()).await.unwrap();
    script(
        &s,
        "drop schema if exists nodidb_e cascade; create schema nodidb_e; create type nodidb_e.punto as (x int, y text);
         create type nodidb_e.estado as enum ('alta', 'baja ñ');
         create table nodidb_e.t (id int primary key, n int[], t text[], m int[][], f timestamptz[], b bytea[], j jsonb[], o bool[], e nodidb_e.estado[],
            p nodidb_e.punto, ps nodidb_e.punto[], js jsonb, by bytea, r int4range, g point, v tsvector, mac macaddr, num numeric[]);
         insert into nodidb_e.t values
            (1, '{1,null,-3}', array['a b', 'null', null, 'c\"d', '', 'x\\y', '{z},', 'it''s'], '{{1,2},{3,4}}', '{2024-01-02 03:04:05+00,infinity}',
             array['\\x0102'::bytea, null], array['{\"a\": [1, \"b c\"]}'::jsonb, '\"s\"', '[1, 2]'], '{t,f}', array['baja ñ']::nodidb_e.estado[],
             '(1,\"a \"\"b\"\"\")', array[row(1, 'x, y')::nodidb_e.punto, null], '[1, {\"b\": null}]', '\\xff00', '[1,5)', '(1,2.5)', '''it''''s'':3A',
             '08:00:2b:01:02:03', '{1.10,12345678901234567890.5}'),
            (2, '{}', '{}', '{}', null, null, '{}', null, null, null, null, '\"solo texto\"', null, 'empty', null, '', null, '{NaN}')",
    )
    .await;
    let sql = round_trip(s.clone(), "", &["nodidb_e", "t"], "id", "select t::text from nodidb_e.t order by id").await;
    assert!(sql.contains("'{1,NULL,-3}'"), "{sql}");
    script(&s, "drop schema nodidb_e cascade").await;
}

/// Lo que el visor deja de necesitar no sigue corriendo en el servidor.
#[tokio::test]
#[ignore]
async fn el_visor_para_en_el_servidor() {
    let s = PostgresDriver.open(cfg()).await.unwrap();
    let running = "select count(*)::int from pg_stat_activity where query like '%pg_sleep(0.011)%' and state = 'active' and pid <> pg_backend_pid()";
    stops(s, "", "public", "orders", "pg_sleep(0.011) is not null", running).await;
}

#[tokio::test]
#[ignore]
async fn cancelar_en_cualquier_momento() {
    para_en_cualquier_momento(PostgresDriver.open(cfg()).await.unwrap(), "", "public", "orders", "pg_sleep(0.05) is not null").await;
}
