//! Herramientas de agentes con el driver SQLite y un archivo temporal, enlaces `nodidb://` y filtros.

use std::sync::{Arc, Mutex};

use async_trait::async_trait;
use serde_json::{json, Value};

use super::dtos::{OpenFilter, OpenRequest};
use super::links::{parse_filter, parse_filters, parse_link, to_request, Link};
use super::ports::{AgentUi, SessionSource};
use super::tools::{environment_of, AgentTools};
use crate::infrastructure::drivers::sqlite::SqliteDriver;
use crate::modules::connections::dtos::Connection;
use crate::modules::shared::errors::AppError;
use crate::modules::shared::ports::{ConnectConfig, ConnectionRepository, DbDriver, DbSession};

const SCHEMA: &str = "
CREATE TABLE usuarios (id INTEGER PRIMARY KEY, nombre TEXT, activo BOOLEAN, bio TEXT);
WITH RECURSIVE n(i) AS (SELECT 1 UNION ALL SELECT i + 1 FROM n WHERE i < 1500)
INSERT INTO usuarios SELECT i, 'Usuario ' || i, i % 2, NULL FROM n;
UPDATE usuarios SET bio = printf('%.2000c', 'x') WHERE id = 1;
";

fn connection(id: &str, name: &str, rest: Value) -> Connection {
    let Value::Object(rest) = rest else { panic!() };
    Connection { id: id.into(), name: name.into(), engine: "sqlite".into(), saved_secrets: vec![], created_at: String::new(), last_used_at: None, rest }
}

struct Repo(Vec<Connection>);

impl ConnectionRepository for Repo {
    fn list(&self) -> Result<Vec<Connection>, AppError> {
        Ok(self.0.clone())
    }
    fn find(&self, id: &str) -> Result<Option<Connection>, AppError> {
        Ok(self.0.iter().find(|c| c.id == id).cloned())
    }
    fn upsert(&self, _: &Connection) -> Result<(), AppError> {
        Ok(())
    }
    fn delete(&self, _: &str) -> Result<(), AppError> {
        Ok(())
    }
}

struct Sessions(Arc<dyn DbSession>);

#[async_trait]
impl SessionSource for Sessions {
    async fn session(&self, _: &str) -> Result<Arc<dyn DbSession>, AppError> {
        Ok(self.0.clone())
    }
}

#[derive(Default)]
struct Ui(Mutex<Vec<OpenRequest>>);

impl AgentUi for Ui {
    fn open(&self, request: OpenRequest) -> Result<(), AppError> {
        self.0.lock().unwrap().push(request);
        Ok(())
    }
}

async fn sqlite(name: &str) -> Arc<dyn DbSession> {
    let db = std::env::temp_dir().join(format!("nodidb-agents-{name}-{}.db", std::process::id()));
    let _ = std::fs::remove_file(&db);
    rusqlite::Connection::open(&db).unwrap().execute_batch(SCHEMA).unwrap();
    let cfg = ConnectConfig { engine: "sqlite".into(), file_path: db.display().to_string(), auth_method: "none".into(), ..Default::default() };
    SqliteDriver.open(cfg).await.unwrap()
}

fn repo() -> Repo {
    Repo(vec![
        connection("c1", "Tienda", json!({ "environment": "production", "database": "", "readOnly": false })),
        connection("c2", "Local", json!({ "color": "green" })),
    ])
}

async fn call(name: &str, args: Value) -> (Result<Value, AppError>, Vec<OpenRequest>) {
    let repo = repo();
    let sessions = Sessions(sqlite(name).await);
    let ui = Ui::default();
    let tools = AgentTools { connections: &repo, sessions: &sessions, ui: &ui, heavy_rows: 1_000_000.0 };
    let tool = args["tool"].as_str().unwrap().to_string();
    let result = tools.call(&tool, &args["args"]).await;
    let opened = ui.0.lock().unwrap().clone();
    (result, opened)
}

#[test]
fn catalogo_con_esquemas_validos() {
    let tools = super::tools::catalog();
    let names: Vec<&str> = tools.as_array().unwrap().iter().map(|t| t["name"].as_str().unwrap()).collect();
    assert_eq!(names, ["list_connections", "list_databases", "list_tables", "describe_table", "query", "open_table", "open_query"]);
    for t in tools.as_array().unwrap() {
        assert_eq!(t["inputSchema"]["type"], "object", "{}", t["name"]);
        assert!(t["description"].as_str().unwrap().len() > 20);
    }
}

#[test]
fn entorno_guardado_o_deducido() {
    assert_eq!(environment_of(&connection("a", "a", json!({ "environment": "staging", "color": "red" }))), "staging");
    assert_eq!(environment_of(&connection("a", "a", json!({ "color": "red" }))), "production");
    assert_eq!(environment_of(&connection("a", "a", json!({ "folder": "Producción" }))), "production");
    assert_eq!(environment_of(&connection("a", "a", json!({}))), "development");
}

#[tokio::test]
async fn lista_conexiones_sin_secretos_y_resuelve_por_nombre() {
    let (r, _) = call("list", json!({ "tool": "list_connections", "args": {} })).await;
    let list = r.unwrap()["connections"].clone();
    assert_eq!(list[0]["name"], "Tienda");
    assert_eq!(list[0]["environment"], "production");
    assert_eq!(list[1]["environment"], "development");
    assert!(!list.to_string().contains("password"));

    let (r, _) = call("noexiste", json!({ "tool": "list_tables", "args": { "connection": "Nada" } })).await;
    let e = r.unwrap_err();
    assert_eq!(e.code.as_deref(), Some("NOT_FOUND"));
    assert!(e.message.contains("Tienda"), "{}", e.message);
}

#[tokio::test]
async fn tablas_y_estructura() {
    let (r, _) = call("tablas", json!({ "tool": "list_tables", "args": { "connection": "tienda" } })).await;
    let tables = r.unwrap()["tables"].clone();
    assert_eq!(tables[0]["name"], "usuarios");

    let (r, _) = call("describe", json!({ "tool": "describe_table", "args": { "connection": "c2", "table": "usuarios" } })).await;
    let d = r.unwrap();
    let cols: Vec<&str> = d["columns"].as_array().unwrap().iter().map(|c| c["name"].as_str().unwrap()).collect();
    assert_eq!(cols, ["id", "nombre", "activo", "bio"]);
}

#[tokio::test]
async fn consulta_de_solo_lectura_con_limite_de_filas() {
    let (r, _) = call("query", json!({ "tool": "query", "args": { "connection": "Local", "sql": "SELECT id, nombre, bio FROM usuarios ORDER BY id", "maxRows": 1200 } })).await;
    let v = r.unwrap();
    assert_eq!(v["rowCount"], 1000, "máximo 1000 aunque pida más");
    assert_eq!(v["truncated"], true);
    assert_eq!(v["columns"][1]["name"], "nombre");
    // Textos largos recortados.
    let bio = v["rows"][0][2].as_str().unwrap();
    assert!(bio.chars().count() <= 1001 && bio.ends_with('…'));

    let (r, _) = call("query-pocas", json!({ "tool": "query", "args": { "connection": "Local", "sql": "SELECT id FROM usuarios WHERE id <= 3" } })).await;
    let v = r.unwrap();
    assert_eq!(v["rowCount"], 3);
    assert_eq!(v["truncated"], false);

    let (r, _) = call("query-escribe", json!({ "tool": "query", "args": { "connection": "Local", "sql": "DELETE FROM usuarios" } })).await;
    assert!(r.is_err(), "una escritura nunca se ejecuta");
}

#[tokio::test]
async fn abre_tabla_con_filtros_validados() {
    let args = json!({ "connection": "Tienda", "table": "usuarios", "filters": [
        { "column": "activo", "operator": "=", "value": "1" },
        { "column": "nombre", "operator": "like", "value": "%9%" }
    ] });
    let (r, opened) = call("open", json!({ "tool": "open_table", "args": args })).await;
    assert_eq!(r.unwrap()["filters"], 2);
    let OpenRequest::Table { connection_id, schema, table, filters, .. } = &opened[0] else { panic!("{opened:?}") };
    assert_eq!((connection_id.as_str(), schema.as_str(), table.as_str()), ("c1", "main", "usuarios"));
    assert_eq!(filters[1].operator, "LIKE");

    let (r, opened) = call("open-mal", json!({ "tool": "open_table", "args": { "connection": "Tienda", "table": "usuarios", "filters": [{ "column": "edad", "operator": "=", "value": "1" }] } })).await;
    assert!(r.unwrap_err().message.contains("edad"));
    assert!(opened.is_empty());

    let (r, _) = call("open-op", json!({ "tool": "open_table", "args": { "connection": "Tienda", "table": "usuarios", "filters": [{ "column": "id", "operator": "; DROP", "value": "1" }] } })).await;
    assert_eq!(r.unwrap_err().code.as_deref(), Some("VALIDATION"));
}

#[tokio::test]
async fn abre_consulta_sin_ejecutarla() {
    let (r, opened) = call("open-q", json!({ "tool": "open_query", "args": { "connection": "Tienda", "sql": "DELETE FROM usuarios WHERE id = 1" } })).await;
    assert_eq!(r.unwrap()["executed"], false);
    assert_eq!(opened, vec![OpenRequest::Query { connection_id: "c1".into(), database: None, sql: "DELETE FROM usuarios WHERE id = 1".into() }]);
}

fn f(column: &str, operator: &str, value: &str, value2: Option<&str>) -> OpenFilter {
    OpenFilter { column: column.into(), operator: operator.into(), value: value.into(), value2: value2.map(Into::into) }
}

#[test]
fn filtros_escritos_a_mano() {
    assert_eq!(parse_filter("edad >= 18").unwrap(), f("edad", ">=", "18", None));
    assert_eq!(parse_filter("edad>18").unwrap(), f("edad", ">", "18", None));
    assert_eq!(parse_filter("estado != baja").unwrap(), f("estado", "<>", "baja", None));
    assert_eq!(parse_filter("nombre like %ana%").unwrap(), f("nombre", "LIKE", "%ana%", None));
    assert_eq!(parse_filter("nombre ILIKE Ana").unwrap(), f("nombre", "ILIKE", "Ana", None));
    assert_eq!(parse_filter("id IN 1,2,3").unwrap(), f("id", "IN", "1,2,3", None));
    assert_eq!(parse_filter("id not in 4, 5").unwrap(), f("id", "NOT IN", "4, 5", None));
    assert_eq!(parse_filter("baja IS NULL").unwrap(), f("baja", "IS NULL", "", None));
    assert_eq!(parse_filter("baja is not null").unwrap(), f("baja", "IS NOT NULL", "", None));
    assert_eq!(parse_filter("\"fecha alta\" BETWEEN 2024-01-01 AND 2024-12-31").unwrap(), f("fecha alta", "BETWEEN", "2024-01-01", Some("2024-12-31")));
    assert!(parse_filter("edad 18").is_err());
    assert!(parse_filter("id INX 3").is_err());
    // Como en SQL: paréntesis y comillas.
    assert_eq!(parse_filter("id IN (30,31)").unwrap(), f("id", "IN", "30,31", None));
    assert_eq!(parse_filter("estado in('alta', 'baja')").unwrap(), f("estado", "IN", "alta,baja", None));
    assert_eq!(parse_filter("nombre = 'O''Brien'").unwrap(), f("nombre", "=", "O'Brien", None));
}

#[test]
fn varias_condiciones_con_and() {
    let all = |t: &str| parse_filters(t).unwrap();
    assert_eq!(all("a = 5 AND b = 4"), vec![f("a", "=", "5", None), f("b", "=", "4", None)]);
    assert_eq!(
        all("a BETWEEN 1 AND 9 and b IS NULL AND c >= 2"),
        vec![f("a", "BETWEEN", "1", Some("9")), f("b", "IS NULL", "", None), f("c", ">=", "2", None)]
    );
    // El AND que es parte del valor se queda en el valor.
    assert_eq!(all("titulo = Tom AND Jerry"), vec![f("titulo", "=", "Tom AND Jerry", None)]);
    assert_eq!(all("titulo = 'x AND y = 1'"), vec![f("titulo", "=", "x AND y = 1", None)]);
    assert_eq!(all("nombre = O'Brien AND edad > 3"), vec![f("nombre", "=", "O'Brien", None), f("edad", ">", "3", None)]);
    assert!(parse_filters("a BETWEEN 1").is_err());
    let link = parse_link("nodidb://open?connection=T&table=u&filter=a%20%3D%205%20AND%20b%20%3D%204&filter=c%20%3D%201").unwrap();
    assert!(matches!(link, Link::Table { filters, .. } if filters.len() == 3));
}

#[test]
fn enlaces_nodidb() {
    let link = parse_link("nodidb://open?connection=Tienda&schema=public&table=usuarios&filter=activo%20%3D%20true&filter=edad%20%3E%3D%2018").unwrap();
    assert_eq!(
        link,
        Link::Table {
            connection: "Tienda".into(),
            database: None,
            schema: Some("public".into()),
            table: "usuarios".into(),
            filters: vec![f("activo", "=", "true", None), f("edad", ">=", "18", None)],
        }
    );
    let link = parse_link("nodidb://query?connection=c2&sql=SELECT%201").unwrap();
    assert_eq!(link, Link::Query { connection: "c2".into(), database: None, sql: "SELECT 1".into() });

    assert!(parse_link("https://open?connection=x&table=y").is_err());
    assert!(parse_link("nodidb://open?table=y").is_err());
    assert!(parse_link("nodidb://run?connection=x&sql=DELETE").is_err(), "no hay enlaces que ejecuten");

    let repo = repo();
    let req = to_request(parse_link("nodidb://open?connection=tienda&table=usuarios").unwrap(), &repo).unwrap();
    assert_eq!(req, OpenRequest::Table { connection_id: "c1".into(), database: None, schema: String::new(), table: "usuarios".into(), filters: vec![], where_sql: None });
    let e = to_request(parse_link("nodidb://open?connection=Otra&table=usuarios").unwrap(), &repo).unwrap_err();
    assert!(e.message.contains("Otra"));
}

#[test]
fn ajustes_por_defecto_y_clave() {
    let path = std::env::temp_dir().join(format!("nodidb-agents-settings-{}.json", std::process::id()));
    let _ = std::fs::remove_file(&path);
    let mut s = super::settings::AgentSettings::load(&path);
    assert!(!s.enabled);
    assert_eq!(s.port, super::settings::DEFAULT_PORT);
    s.enabled = true;
    s.ensure_token();
    assert_eq!(s.token.len(), 64);
    s.save(&path).unwrap();
    assert_eq!(super::settings::AgentSettings::load(&path), s);
    #[cfg(unix)]
    {
        use std::os::unix::fs::PermissionsExt;
        assert_eq!(std::fs::metadata(&path).unwrap().permissions().mode() & 0o777, 0o600);
    }
}

#[tokio::test]
async fn abre_tabla_con_condicion_sql_validada() {
    let (r, opened) = call("where", json!({ "tool": "open_table", "args": { "connection": "Tienda", "table": "usuarios", "where": "id % 2 = 0", "filters": [{ "column": "activo", "operator": "=", "value": "1" }] } })).await;
    assert_eq!(r.unwrap()["where"], true);
    let OpenRequest::Table { where_sql, filters, .. } = &opened[0] else { panic!() };
    assert_eq!(where_sql.as_deref(), Some("id % 2 = 0"));
    assert_eq!(filters.len(), 1);

    let (r, opened) = call("where-mal", json!({ "tool": "open_table", "args": { "connection": "Tienda", "table": "usuarios", "where": "edad > 3" } })).await;
    assert!(r.unwrap_err().message.contains("no es válida"));
    assert!(opened.is_empty());

    for bad in ["1 = 1; DELETE FROM usuarios", "1 = 1 -- fin", "1 /* x */ = 1"] {
        let (r, opened) = call("where-inyeccion", json!({ "tool": "open_table", "args": { "connection": "Tienda", "table": "usuarios", "where": bad } })).await;
        assert_eq!(r.unwrap_err().code.as_deref(), Some("VALIDATION"), "{bad}");
        assert!(opened.is_empty());
    }
}
