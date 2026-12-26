//! Contra el Firebird 5 del grupo `nodidb-motores` (contenedor `firebird-global`, 127.0.0.1:3050), con los datos de
//! prueba de `tienda.fdb`.
//! `docker compose -f docker/motores/compose.yaml up -d firebird` y `cargo test -- --ignored drivers::firebird`.

use std::collections::HashMap;
use std::sync::Arc;

use serde_json::{json, Value};
use tokio_util::sync::CancellationToken;

use super::FirebirdDriver;
use crate::modules::explorer::dtos::TableKind;
use crate::modules::query::dtos::{ColumnMeta, OrderBy, QueryResult, RunQueryRequest, TableDataRequest, TableFilter};
use crate::modules::query::totals::testing::{stops, total};
use crate::modules::shared::errors::AppError;
use crate::modules::shared::ports::{ConnectConfig, DbDriver, DbSession, RowSink};

/// Los tests de `tests_guard` comprueban el estado del servidor: de uno en uno.
pub(super) static LOCK: tokio::sync::Mutex<()> = tokio::sync::Mutex::const_new(());

pub(super) fn cfg(read_only: bool) -> ConnectConfig {
    ConnectConfig {
        engine: "firebird".into(),
        host: "127.0.0.1".into(),
        port: 3050,
        database: "/var/lib/firebird/data/tienda.fdb".into(),
        user: "SYSDBA".into(),
        secrets: HashMap::from([("password".to_string(), "dev123".to_string())]),
        read_only,
        connect_timeout_sec: 5,
        ..Default::default()
    }
}

pub(super) fn req(sql: &str, limit: Option<u64>, timeout_sec: Option<u64>) -> RunQueryRequest {
    RunQueryRequest { database: String::new(), sql: sql.into(), limit, offset: 0, timeout_sec }
}

pub(super) async fn exec(s: &dyn DbSession, sql: &str) -> Result<Vec<QueryResult>, AppError> {
    s.run(&req(sql, None, None), CancellationToken::new()).await
}

pub(super) async fn scalar(s: &dyn DbSession, sql: &str) -> Value {
    exec(s, sql).await.unwrap()[0].rows[0][0].clone()
}

pub(super) async fn open(read_only: bool) -> Arc<dyn DbSession> {
    FirebirdDriver.open(cfg(read_only)).await.unwrap()
}

#[derive(Default)]
pub(super) struct Collect {
    pub columns: Vec<ColumnMeta>,
    pub rows: Vec<Vec<Value>>,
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
async fn prueba_conexion_y_explorador() {
    let info = FirebirdDriver.test(&cfg(true)).await.unwrap();
    assert!(info.version.starts_with("Firebird 5"), "{}", info.version);
    let s = open(true).await;
    assert_eq!(s.list_schemas("").await.unwrap()[0].name, "tienda");
    let tables = s.list_tables("", "tienda").await.unwrap();
    let names: Vec<&str> = tables.iter().map(|t| t.name.as_str()).collect();
    for t in ["CLIENTES", "PEDIDOS", "PRODUCTOS", "TMP_NOTAS", "V_PEDIDOS"] {
        assert!(names.contains(&t), "{names:?}");
    }
    assert_eq!(tables.iter().find(|t| t.name == "V_PEDIDOS").unwrap().kind, TableKind::View);
    assert_eq!(tables.iter().find(|t| t.name == "CLIENTES").unwrap().comment.as_deref(), Some("Clientes de la tienda"));

    let d = s.table_details("", "tienda", "PEDIDOS").await.unwrap();
    let id = &d.columns[0];
    assert!(id.is_primary_key && !id.nullable && id.data_type == "integer");
    let fk = d.columns.iter().find(|c| c.name == "CLIENTE_ID").unwrap().foreign_key.as_ref().unwrap();
    assert_eq!((fk.table.as_str(), fk.column.as_str()), ("CLIENTES", "ID"));
    assert!(d.indexes[0].is_primary && d.indexes.iter().any(|i| i.name == "IDX_PEDIDOS_FECHA"));
    assert_eq!(d.relations_out.len(), 2);
    let cli = s.list_columns("", "tienda", "CLIENTES").await.unwrap();
    let saldo = cli.iter().find(|c| c.name == "SALDO").unwrap();
    assert_eq!((saldo.data_type.as_str(), saldo.default_value.as_deref()), ("numeric(12,2)", Some("0")));
    assert_eq!(s.table_details("", "tienda", "CLIENTES").await.unwrap().relations_in.len(), 1);

    let ddl = s.table_ddl("", "tienda", "PEDIDOS").await.unwrap();
    assert!(ddl.contains("CREATE TABLE \"PEDIDOS\"") && ddl.contains("FOREIGN KEY (\"CLIENTE_ID\") REFERENCES \"CLIENTES\""), "{ddl}");
    assert!(ddl.contains("CREATE INDEX \"IDX_PEDIDOS_FECHA\""), "{ddl}");
    assert!(s.table_ddl("", "tienda", "V_PEDIDOS").await.unwrap().starts_with("CREATE VIEW \"V_PEDIDOS\" AS"));

    let f = s.list_functions("", "tienda").await.unwrap();
    let total = f.iter().find(|f| f.name == "TOTAL_CLIENTE").unwrap();
    assert_eq!((total.arguments.as_str(), total.return_type.as_str()), ("CID", "procedure (TOTAL)"));
    assert_eq!(f.iter().find(|f| f.name == "DOBLE").unwrap().return_type, "integer");
    assert!(s.list_columns("", "tienda", "NO_EXISTE").await.is_err());
    s.close().await;
}

#[tokio::test]
#[ignore]
async fn consultas_y_tipos() {
    let s = open(true).await;
    let r = &exec(s.as_ref(), "select * from productos order by id;\n select id from clientes order by id").await.unwrap();
    assert_eq!(r.len(), 2);
    let types: Vec<&str> = r[0].columns.iter().map(|c| c.data_type.as_str()).collect();
    assert_eq!(types[..4], ["integer", "varchar", "decimal(?,2)", "smallint"]);
    let row = &r[0].rows[0];
    assert_eq!(row[1], json!("Teclado"));
    assert_eq!(row[2], json!("25.90"));
    assert_eq!(row[5], json!("Teclado mecánico en español"));
    assert_eq!((row[6].clone(), row[7].clone()), (json!("2026-01-15"), json!("10:30:00")));
    assert_eq!(row[8], json!("9007199254740993"));
    assert_eq!(row[9], json!("170141183460469231731687303715884105727"));
    assert_eq!(r[1].rows.len(), 3);

    let limited = s.run(&req("select id from clientes order by id", Some(2), None), CancellationToken::new()).await.unwrap();
    assert!(limited[0].truncated && limited[0].rows.len() == 2);
    let block = "execute block returns (n int) as declare x int = 2; begin n = x; suspend; end";
    assert_eq!(scalar(s.as_ref(), block).await, json!(2));
    let p = &exec(s.as_ref(), "execute procedure total_cliente(1)").await.unwrap()[0];
    assert_eq!((p.columns[0].name.as_str(), p.rows[0][0].clone()), ("TOTAL", json!(3)));
    assert_eq!(scalar(s.as_ref(), "select doble(21) from rdb$database").await, json!(42));
    let err = exec(s.as_ref(), "select * from pedidoz").await.unwrap_err();
    assert_eq!(err.code.as_deref(), Some("42S02"));
    s.close().await;
}

#[tokio::test]
#[ignore]
async fn exportar_visor_y_cancelar() {
    let s = open(true).await;
    let mut sink = Collect::default();
    let n = s.stream("", "select id, nombre from clientes order by id;", CancellationToken::new(), &mut sink).await.unwrap();
    assert_eq!((n, sink.columns.len(), sink.rows[2][1].clone()), (3, 2, json!("Marta Ruiz")));

    let mut r = TableDataRequest {
        database: String::new(),
        schema: "tienda".into(),
        table: "CLIENTES".into(),
        filters: vec![TableFilter { column: "NOMBRE".into(), operator: "ILIKE".into(), value: "%ruiz%".into(), value2: None }],
        raw_where: None,
        order_by: None,
        limit: 10,
        offset: 0,
    };
    let page = s.table_data(&r, CancellationToken::new()).await.unwrap();
    assert_eq!((total(&*s, &r).await, page.result.rows[0][0].clone()), (1, json!(3)));
    r.filters.clear();
    r.order_by = Some(OrderBy { column: "SALDO".into(), direction: "desc".into() });
    r.limit = 2;
    r.offset = 1;
    let page = s.table_data(&r, CancellationToken::new()).await.unwrap();
    assert_eq!(total(&*s, &r).await, 3);
    assert_eq!(page.result.rows.iter().map(|row| row[0].clone()).collect::<Vec<_>>(), vec![json!(2), json!(3)]);
    assert!(page.export_statement.contains("ORDER BY \"SALDO\" DESC, \"ID\""));

    let slow = "select count(*) from rdb$fields a, rdb$fields b, rdb$fields c";
    let err = s.run(&req(slow, None, Some(1)), CancellationToken::new()).await.unwrap_err();
    assert_eq!(err.code.as_deref(), Some("TIMEOUT"), "{}", err.message);
    // La conexión sigue sirviendo después de cancelar.
    assert_eq!(scalar(s.as_ref(), "select 1 from rdb$database").await, json!(1));
    s.close().await;
}

#[tokio::test]
#[ignore]
async fn vuelve_sola_si_el_servidor_corta_la_conexion() {
    let _guard = LOCK.lock().await;
    let (s, admin) = (open(false).await, open(false).await);
    assert_eq!(scalar(s.as_ref(), "SELECT 1 FROM rdb$database").await, json!(1));
    // Lo mismo que ve un cliente cuando el servidor se reinicia.
    exec(admin.as_ref(), "DELETE FROM mon$attachments WHERE mon$attachment_id <> CURRENT_CONNECTION AND mon$system_flag = 0").await.unwrap();
    // Recién usada no se comprueba: como mucho falla una vez.
    let _ = exec(s.as_ref(), "SELECT 1 FROM rdb$database").await;
    assert_eq!(scalar(s.as_ref(), "SELECT 2 FROM rdb$database").await, json!(2));
    exec(admin.as_ref(), "DELETE FROM mon$attachments WHERE mon$attachment_id <> CURRENT_CONNECTION AND mon$system_flag = 0").await.unwrap_or_default();
    tokio::time::sleep(std::time::Duration::from_millis(2_100)).await;
    // Tras un rato sin usarla, ni una: ni el explorador ni las consultas.
    assert!(!s.list_tables("", "tienda").await.unwrap().is_empty());
    assert_eq!(scalar(s.as_ref(), "SELECT 3 FROM rdb$database").await, json!(3));
    s.close().await;
    assert_eq!(exec(s.as_ref(), "SELECT 1 FROM rdb$database").await.err().unwrap().code.as_deref(), Some("CLOSED"));
}

/// Exportar a SQL y volver a cargarlo deja las mismas filas.
#[tokio::test]
#[ignore]
async fn el_sql_exportado_se_puede_volver_a_cargar() {
    let s = open(false).await;
    let _ = exec(&*s, "drop table nodidb_vuelta").await;
    exec(&*s, "create table nodidb_vuelta (id int primary key, b boolean, t varchar(60) character set utf8, bl blob sub_type text character set utf8, bi blob sub_type 0,
                n numeric(18, 4), bg bigint, d date, ti time, ts timestamp, f double precision)").await.unwrap();
    exec(&*s, "insert into nodidb_vuelta values (1, true, 'it''s \\ \"q\" ñ', 'largo ñ', x'00FF27', 12345678901234.5678, 9223372036854775807, date '2024-01-02', time '03:04:05.678',
                timestamp '2024-01-02 03:04:05.678', 1.5e-7);
               insert into nodidb_vuelta (id, b, t) values (2, false, '');
               insert into nodidb_vuelta (id) values (3)").await.unwrap();
    let text = "select id, b, t, bl, bi, n, bg, d, ti, ts, f from nodidb_vuelta order by id";
    crate::modules::export::testing::round_trip(s.clone(), "", &["NODIDB_VUELTA"], "id", text).await;
    // La sesión que exportó puede tenerla aún en uso: la borra la próxima vez.
    let _ = exec(&*s, "drop table nodidb_vuelta").await;
}

/// Lo que el visor deja de necesitar no sigue corriendo en el servidor.
#[tokio::test]
#[ignore]
async fn el_visor_para_en_el_servidor() {
    let slow = "(select count(*) from rdb$fields a cross join rdb$fields b cross join rdb$fields c where a.rdb$field_name > b.rdb$field_name) > -1";
    let table = "NODIDB_LENTA";
    let s = open(false).await;
    let _ = exec(&*s, "create table nodidb_lenta (id int primary key)").await;
    let _ = exec(&*s, "insert into nodidb_lenta values (1)").await;
    // Con una sola conexión: si siguiera corriendo, la comprobación no volvería.
    stops(s, "", "", table, slow, "select 0 from rdb$database").await;
}
