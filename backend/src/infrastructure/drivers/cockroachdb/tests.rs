//! Contra el CockroachDB del grupo `nodidb-motores` (contenedor `cockroachdb-global`, 26257, `--insecure`, usuario `root`).
//! `docker compose -f docker/motores/compose.yaml up -d cockroachdb` y `cargo test -- --ignored drivers::cockroachdb`.

use serde_json::{json, Value};
use tokio_util::sync::CancellationToken;

use super::CockroachDriver;
use crate::modules::query::dtos::{ColumnMeta, RunQueryRequest};
use crate::modules::query::totals::testing::{stops, total};
use crate::modules::shared::errors::AppError;
use crate::modules::shared::ports::{ConnectConfig, DbDriver, DbSession, RowSink, SslSettings};

/// Los tests rehacen las mismas tablas: de uno en uno.
static LOCK: tokio::sync::Mutex<()> = tokio::sync::Mutex::const_new(());

fn cfg(read_only: bool) -> ConnectConfig {
    ConnectConfig {
        engine: "cockroachdb".into(),
        host: "127.0.0.1".into(),
        port: 26257,
        database: "defaultdb".into(),
        user: "root".into(),
        auth_method: "password".into(),
        ssl: SslSettings { mode: "disable".into(), ..Default::default() },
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

async fn count(s: &dyn DbSession) -> Value {
    exec(s, "select count(*)::int from nodidb_orders").await.unwrap()[0].rows[0][0].clone()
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
    let _guard = LOCK.lock().await;
    assert!(CockroachDriver.test(&cfg(false)).await.unwrap().version.contains("CockroachDB"));
    let rw = CockroachDriver.open(cfg(false)).await.unwrap();
    exec(
        rw.as_ref(),
        "drop table if exists nodidb_x; drop table if exists nodidb_orders; drop table if exists nodidb_customers;
         create table nodidb_customers (id int primary key, name text);
         create table nodidb_orders (id int primary key, customer_id int not null references nodidb_customers(id), total decimal(10,2));
         insert into nodidb_customers select i, 'c' || i::text from generate_series(1, 10) as i;
         insert into nodidb_orders select i, 1 + i % 10, i * 0.5 from generate_series(1, 100) as i",
    )
    .await
    .unwrap();

    let tables = rw.list_tables("defaultdb", "public").await.unwrap();
    assert!(tables.iter().any(|t| t.name == "nodidb_orders"));
    let d = rw.table_details("defaultdb", "public", "nodidb_orders").await.unwrap();
    let fk = d.columns.iter().find(|c| c.name == "customer_id").unwrap().foreign_key.clone().unwrap();
    assert_eq!(fk.table, "nodidb_customers");
    assert!(d.columns[0].is_primary_key);
    let r = exec(rw.as_ref(), "select id, total from nodidb_orders order by id limit 1").await.unwrap();
    assert_eq!(r[0].rows[0][0], json!(1));

    let ro = CockroachDriver.open(cfg(true)).await.unwrap();
    for sql in [
        "delete from nodidb_orders",
        "set default_transaction_read_only = off; delete from nodidb_orders",
        "begin read write; delete from nodidb_orders; commit",
        "commit; delete from nodidb_orders",
        // DDL: CockroachDB lo autocompromete fuera de la transacción READ ONLY (`autocommit_before_ddl`).
        "create table nodidb_x (a int)",
        "alter table nodidb_orders add column x int",
        "set default_transaction_read_only = off",
        "drop table nodidb_customers cascade",
    ] {
        let _ = exec(ro.as_ref(), sql).await;
    }
    // Comprobado en el servidor, no por el error (un «ya existe» también es error): nada cambió.
    let left = exec(rw.as_ref(), "select table_name::text from information_schema.tables where table_name like 'nodidb%' order by 1").await.unwrap();
    assert_eq!(left[0].rows, vec![vec![json!("nodidb_customers")], vec![json!("nodidb_orders")]]);
    let cols = exec(rw.as_ref(), "select count(*)::int from information_schema.columns where table_name = 'nodidb_orders'").await.unwrap();
    assert_eq!(cols[0].rows[0][0], json!(3));
    assert_eq!(exec(ro.as_ref(), "select count(*) from nodidb_orders").await.unwrap()[0].rows[0][0], json!(100));

    // Exportar y agentes: una sola consulta de lectura, también en una conexión de escritura.
    let mut sink = Sink::default();
    rw.stream("defaultdb", "select * from nodidb_orders", CancellationToken::new(), &mut sink).await.unwrap();
    assert_eq!(sink.0, 100);
    for bad in ["delete from nodidb_orders", "commit; delete from nodidb_orders", "select 1; delete from nodidb_orders"] {
        assert!(rw.stream("defaultdb", bad, CancellationToken::new(), &mut Sink::default()).await.is_err(), "debería rechazar: {bad}");
    }
    assert_eq!(count(rw.as_ref()).await, json!(100));
}

/// Entrar con certificado. Contra PostgreSQL (`docker/certificado/start.sh`, puerto 5434), que usa el mismo driver y
/// exige el certificado; la clave está en el formato de `cockroach cert create-client`.
#[tokio::test]
#[ignore]
async fn entra_con_certificado_de_cliente() {
    let file = |name: &str| format!("{}/../docker/certificado/out/{name}", env!("CARGO_MANIFEST_DIR"));
    assert!(std::fs::read_to_string(file("client.key")).unwrap().contains("BEGIN RSA PRIVATE KEY"));
    let cfg = ConnectConfig {
        host: "localhost".into(),
        port: 5434,
        database: "dev".into(),
        user: "dev".into(),
        auth_method: "client-cert".into(),
        ssl: SslSettings {
            mode: "verify-full".into(),
            ca_path: file("ca.crt"),
            cert_path: file("client.crt"),
            key_path: file("client.key"),
            reject_unauthorized: true,
        },
        ..cfg(true)
    };
    let s = CockroachDriver.open(cfg.clone()).await.unwrap();
    assert_eq!(exec(s.as_ref(), "select current_user::text").await.unwrap()[0].rows[0][0], json!("dev"));
    // Sin certificado el servidor no deja entrar, aunque haya contraseña.
    let mut bare = ConnectConfig { auth_method: "password".into(), ..cfg };
    bare.ssl.cert_path.clear();
    bare.secrets.insert("password".into(), "dev123".into());
    assert!(CockroachDriver.open(bare).await.is_err());
}

/// Una transacción que el script deja abierta se deshace y se avisa (ver `drivers::tx_tests`).
#[tokio::test]
#[ignore]
async fn transaccion_abierta_se_deshace_y_avisa() {
    let _guard = LOCK.lock().await;
    let (a, b) = (CockroachDriver.open(cfg(false)).await.unwrap(), CockroachDriver.open(cfg(false)).await.unwrap());
    crate::infrastructure::drivers::tx_tests::check(a, b, "begin").await;
}

#[tokio::test]
#[ignore]
async fn guarda_enteros_los_textos_de_longitud_fija() {
    let _guard = LOCK.lock().await;
    crate::infrastructure::drivers::postgres::tests::check_fixed_length(CockroachDriver.open(cfg(false)).await.unwrap()).await;
}

/// El visor abre una tabla sin filtro: contar las filas no puede abortar la transacción de lectura.
#[tokio::test]
#[ignore]
async fn el_visor_abre_una_tabla_sin_filtro() {
    let _guard = LOCK.lock().await;
    let s = CockroachDriver.open(cfg(true)).await.unwrap();
    let rw = CockroachDriver.open(cfg(false)).await.unwrap();
    exec(rw.as_ref(), "drop table if exists nodidb_visor; create table nodidb_visor (id int primary key); insert into nodidb_visor select generate_series(1, 30)").await.unwrap();
    let req = crate::modules::query::dtos::TableDataRequest {
        database: String::new(),
        schema: "public".into(),
        table: "nodidb_visor".into(),
        filters: Vec::new(),
        raw_where: None,
        order_by: None,
        limit: 10,
        offset: 0,
    };
    let page = s.table_data(&req, CancellationToken::new()).await.unwrap();
    assert_eq!((page.result.rows.len(), total(&*s, &req).await), (10, 30));
    exec(rw.as_ref(), "drop table nodidb_visor").await.unwrap();
}

#[tokio::test]
#[ignore]
async fn estima_los_recorridos_completos() {
    let s = CockroachDriver.open(cfg(false)).await.unwrap();
    exec(s.as_ref(), "drop table if exists nodidb_plan; create table nodidb_plan (id int primary key, n int)").await.unwrap();
    exec(s.as_ref(), "insert into nodidb_plan select g, g from generate_series(1, 500) g").await.unwrap();
    exec(s.as_ref(), "analyze nodidb_plan").await.unwrap();
    let full = s.estimate("", "select * from nodidb_plan where n = 3").await.unwrap().unwrap();
    assert_eq!((full.scanned_rows, full.full_scans[0].table.as_str()), (500.0, "nodidb_plan"));
    assert_eq!(s.estimate("", "select * from nodidb_plan where id = 3").await.unwrap().unwrap().scanned_rows, 0.0);
    exec(s.as_ref(), "drop table nodidb_plan").await.unwrap();
}

/// Exportar a SQL y volver a cargarlo deja las mismas filas, también con listas y compuestos.
#[tokio::test]
#[ignore]
async fn el_sql_exportado_se_puede_volver_a_cargar() {
    let s = CockroachDriver.open(cfg(false)).await.unwrap();
    exec(&*s, "drop table if exists nodidb_vuelta; drop type if exists nodidb_estado; drop type if exists nodidb_punto").await.unwrap();
    exec(&*s, "create type nodidb_estado as enum ('alta', 'baja ñ'); create type nodidb_punto as (x int, y text)").await.unwrap();
    exec(
        &*s,
        "create table nodidb_vuelta (id int primary key, n int[], t text[], f timestamptz[], b bytea[], o bool[], e nodidb_estado, es nodidb_estado[], p nodidb_punto,
            js jsonb, by bytea, num numeric[], d decimal(30, 5), u uuid, i inet, iv interval, ti time, da date, bi bit(4), v tsvector, bo bool, fl float8, big int8)",
    )
    .await
    .unwrap();
    exec(
        &*s,
        "insert into nodidb_vuelta values
            (1, array[1, null, -3], array['a b', 'null', null, 'c\"d', '', 'x\\y', '{z},', 'it''s'], array['2024-01-02 03:04:05.678+00'::timestamptz], array[x'0102'::bytea, null],
             array[true, false], 'baja ñ', array['baja ñ'::nodidb_estado, 'alta'], row(1, 'a \"b\", c')::nodidb_punto, '\"solo texto\"', x'ff00'::bytea, array[1.10, 12345678901234567890.5],
             1234567890123456789012345.12345, '61f0c404-5cb3-11e7-907b-a6006ad3dba0', '10.0.0.1/8', '1 mon 2 days 03:04:05.5', '03:04:05.678', '2024-01-02', B'1010',
             'it:3A dos:1', true, 1.5e-7, 9223372036854775807),
            (2, array[]:::int[], array[]:::text[], null, null, null, 'alta', null, null, '{\"a\": [1, \"b\\\\c\"], \"n\": 9007199254740993}', x''::bytea, array['NaN'::numeric], 0, null, null,
             null, null, null, null, null, false, 'inf'::float8, -5),
            (3, null, null, null, null, null, null, null, null, '\"123\"', null, null, null, null, null, null, null, null, null, null, null, null, null)",
    )
    .await
    .unwrap();
    let text = "select id, n::text, t::text, f::text, b::text, o::text, e::text, es::text, p::text, js::text, jsonb_typeof(js), encode(by, 'hex'), num::text, d::text, u::text, i::text,
                iv::text, ti::text, da::text, bi::text, v::text, bo::text, fl::text, big::text from nodidb_vuelta order by id";
    crate::modules::export::testing::round_trip(s.clone(), "", &["nodidb_vuelta"], "id", text).await;
    exec(&*s, "drop table nodidb_vuelta; drop type nodidb_estado; drop type nodidb_punto").await.unwrap();
}

/// Lo que el visor deja de necesitar no sigue corriendo en el servidor.
#[tokio::test]
#[ignore]
async fn el_visor_para_en_el_servidor() {
    let s = CockroachDriver.open(cfg(false)).await.unwrap();
    exec(&*s, "create table if not exists nodidb_lenta (id int primary key); upsert into nodidb_lenta select generate_series(1, 3000)").await.unwrap();
    let running = "select count(*)::int from [show cluster statements] where query like '%pg_sleep(%' and query not like '%cluster%'";
    stops(s.clone(), "", "public", "nodidb_lenta", "pg_sleep(0.011)", running).await;
    exec(&*s, "drop table nodidb_lenta").await.unwrap();
}
