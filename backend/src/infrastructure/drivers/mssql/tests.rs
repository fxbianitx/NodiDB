//! Contra el SQL Server de `docker/compose.yaml` (puerto 1433, usuario `sa`). Crean su propia base `nodidb`:
//! `docker compose -f docker/compose.yaml up -d mssql` y `cargo test -- --ignored drivers::mssql`.
//! En Mac con chip Apple, Docker Desktop necesita Rosetta para la imagen amd64.

use std::collections::HashMap;
use std::sync::Arc;

use serde_json::{json, Value};
use tokio_util::sync::CancellationToken;

use super::MssqlDriver;
use crate::modules::editing::dtos::{AccessReason, InputKind};
use crate::modules::editing::testing::{update, update_many, UpdateOne};
use crate::modules::explorer::dtos::TableKind;
use crate::modules::query::dtos::{OrderBy, RunQueryRequest, TableDataRequest, TableFilter};
use crate::modules::query::totals::testing::{stops, total};
use crate::modules::shared::ports::{ConnectConfig, DbDriver, DbSession};

pub(super) const DB: &str = "nodidb";

pub(super) fn cfg(database: &str) -> ConnectConfig {
    ConnectConfig {
        engine: "mssql".into(),
        host: "127.0.0.1".into(),
        port: 1433,
        database: database.into(),
        user: "sa".into(),
        auth_method: "password".into(),
        params: serde_json::from_value(json!({ "opt.encrypt": "mandatory", "opt.trustServerCertificate": true })).unwrap(),
        secrets: HashMap::from([("password".into(), "Dev12345!".into())]),
        ..Default::default()
    }
}

pub(super) fn run(sql: &str, limit: Option<u64>) -> RunQueryRequest {
    RunQueryRequest { database: DB.into(), sql: sql.into(), limit, offset: 0, timeout_sec: None }
}

/// Base `nodidb` con tablas de prueba (se rehacen en cada test que las usa).
pub(super) async fn setup() -> Arc<dyn DbSession> {
    let master = MssqlDriver.open(cfg("master")).await.unwrap();
    master.run(&RunQueryRequest { database: "master".into(), ..run("IF DB_ID('nodidb') IS NULL CREATE DATABASE nodidb", None) }, CancellationToken::new()).await.unwrap();
    master.close().await;
    let s = MssqlDriver.open(cfg(DB)).await.unwrap();
    let script = "
        IF OBJECT_ID('dbo.v_items') IS NOT NULL DROP VIEW dbo.v_items;
        IF OBJECT_ID('dbo.items') IS NOT NULL DROP TABLE dbo.items;
        IF OBJECT_ID('dbo.owners') IS NOT NULL DROP TABLE dbo.owners;
        CREATE TABLE dbo.owners (id int NOT NULL CONSTRAINT pk_owners PRIMARY KEY, name nvarchar(50) NOT NULL);
        CREATE TABLE dbo.items (
            id int IDENTITY(1,1) CONSTRAINT pk_items PRIMARY KEY,
            owner_id int NULL CONSTRAINT fk_items_owner REFERENCES dbo.owners(id),
            name nvarchar(50) NOT NULL,
            status varchar(10) NOT NULL CONSTRAINT df_items_status DEFAULT 'active' CONSTRAINT ck_items_status CHECK (status IN ('active', 'inactive')),
            price decimal(10,2) NULL,
            active bit NOT NULL DEFAULT 1,
            born date NULL,
            seen datetime NULL,
            stamp datetimeoffset(3) NULL,
            guid uniqueidentifier NOT NULL DEFAULT NEWID(),
            total AS (price * 2),
            raw varbinary(10) NULL
        );
        CREATE INDEX ix_items_name ON dbo.items (name) INCLUDE (price);
        INSERT INTO dbo.owners VALUES (1, N'Ana'), (2, N'Luis');
        INSERT INTO dbo.items (owner_id, name, status, price, born, seen, stamp)
        VALUES (1, N'Mesa', 'active', 12.50, '2024-02-29', '2024-01-02T03:04:05.123', '2024-01-02 03:04:05.5 +02:00'),
               (2, N'Silla', 'inactive', NULL, NULL, NULL, NULL);
        INSERT INTO dbo.items (name) SELECT TOP 3000 'x' FROM sys.all_objects a CROSS JOIN sys.all_objects b;
        GO
        CREATE VIEW dbo.v_items AS SELECT id, name FROM dbo.items;
        GO
        EXEC sys.sp_addextendedproperty 'MS_Description', N'Cosas', 'SCHEMA', 'dbo', 'TABLE', 'items';";
    s.run(&run(script, None), CancellationToken::new()).await.unwrap();
    s
}

#[tokio::test]
#[ignore]
async fn prueba_y_explora() {
    let info = MssqlDriver.test(&cfg("master")).await.unwrap();
    assert!(info.version.starts_with("SQL Server 20"), "{}", info.version);
    // Cifrado obligatorio y también sin cifrar.
    let mut plain = cfg("master");
    plain.params.insert("opt.encrypt".into(), json!("disabled"));
    assert!(MssqlDriver.test(&plain).await.is_ok());
    let mut untrusted = cfg("master");
    untrusted.params.insert("opt.trustServerCertificate".into(), json!(false));
    assert_eq!(MssqlDriver.test(&untrusted).await.err().unwrap().code.as_deref(), Some("SSL"));
    let mut bad = cfg("master");
    bad.secrets.insert("password".into(), "mala".into());
    assert_eq!(MssqlDriver.test(&bad).await.err().unwrap().code.as_deref(), Some("18456"));

    let s = setup().await;
    let dbs = s.list_databases().await.unwrap();
    assert!(dbs.iter().any(|d| d.name == DB) && !dbs.iter().any(|d| d.name == "master"), "{dbs:?}");
    assert_eq!(s.list_schemas(DB).await.unwrap()[0].name, "dbo");
    let tables = s.list_tables(DB, "dbo").await.unwrap();
    assert!(tables.iter().any(|t| t.name == "v_items" && t.kind == TableKind::View));
    assert_eq!(tables.iter().find(|t| t.name == "items").unwrap().comment.as_deref(), Some("Cosas"));

    let d = s.table_details(DB, "dbo", "items").await.unwrap();
    assert!(d.summary.estimated_rows > 3000, "{}", d.summary.estimated_rows);
    let col = |n: &str| d.columns.iter().find(|c| c.name == n).unwrap();
    assert_eq!(col("name").data_type, "nvarchar(50)");
    assert_eq!(col("price").data_type, "decimal(10,2)");
    assert_eq!(col("status").default_value.as_deref(), Some("'active'"));
    assert_eq!(col("id").default_value.as_deref(), Some("IDENTITY"));
    assert_eq!(col("owner_id").foreign_key.as_ref().map(|f| f.table.as_str()), Some("owners"));
    assert!(col("id").is_primary_key);
    assert!(d.indexes.iter().any(|i| i.is_primary && i.columns == ["id"] && i.method == "clustered"));
    assert!(d.indexes.iter().any(|i| i.name == "ix_items_name" && i.columns == ["name"]));
    assert!(d.relations_out.iter().any(|r| r.to_table == "dbo.owners" && r.constraint_name == "fk_items_owner"));

    let ddl = s.table_ddl(DB, "dbo", "items").await.unwrap();
    for part in ["CREATE TABLE [dbo].[items]", "IDENTITY(1,1)", "[total] AS", "CONSTRAINT [pk_items] PRIMARY KEY CLUSTERED ([id])", "REFERENCES [dbo].[owners] ([id])", "INCLUDE ([price])"] {
        assert!(ddl.contains(part), "falta «{part}» en:\n{ddl}");
    }
    assert!(s.table_ddl(DB, "dbo", "v_items").await.unwrap().contains("CREATE VIEW"));
}

#[tokio::test]
#[ignore]
async fn ejecuta_con_tipos_limite_y_errores() {
    let s = setup().await;
    let r = s
        .run(
            &run(
                "DECLARE @n int = 1;\nSELECT @n AS n, CAST(12.50 AS decimal(10,2)) AS d, N'ñ' AS t, CAST(1 AS bit) AS b, \
                 CAST('2024-01-02 03:04:05.1200000' AS datetime2) AS dt, CAST(NULL AS int) AS z, CAST(9007199254740993 AS bigint) AS big;\n\
                 SELECT * FROM dbo.items ORDER BY id",
                Some(100),
            ),
            CancellationToken::new(),
        )
        .await
        .unwrap();
    assert_eq!(r.len(), 2);
    assert_eq!(r[0].rows[0], vec![json!(1), json!("12.50"), json!("ñ"), json!(true), json!("2024-01-02 03:04:05.12"), Value::Null, json!("9007199254740993")]);
    assert!(r[1].truncated && r[1].rows.len() == 100);
    let mesa = &r[1].rows[0];
    let at = |n: &str| r[1].columns.iter().position(|c| c.name == n).unwrap();
    assert_eq!(mesa[at("seen")], json!("2024-01-02 03:04:05.123"));
    assert_eq!(mesa[at("stamp")], json!("2024-01-02 03:04:05.5+02:00"));
    assert_eq!(mesa[at("raw")], Value::Null);

    // Un resultado enorme se corta en el servidor y el script sigue en la misma conexión.
    let big = s
        .run(
            &run("SELECT a.object_id FROM sys.all_objects a CROSS JOIN sys.all_objects b CROSS JOIN sys.all_objects c\nGO\nSELECT 7 AS siete", Some(10)),
            CancellationToken::new(),
        )
        .await
        .unwrap();
    assert!(big[0].truncated && big[0].rows.len() == 10);
    assert_eq!(big[1].rows[0], vec![json!(7)]);

    // La conexión sigue sirviendo tras cortar el resultado.
    let n = s.run(&run("UPDATE dbo.items SET price = price WHERE status = 'active'", None), CancellationToken::new()).await.unwrap();
    assert!(n[0].rows_affected.unwrap() > 1);

    let err = s.run(&run("SELECT 1\nGO\nSELECT *\nFROMM dbo.items", None), CancellationToken::new()).await.err().unwrap();
    assert_eq!((err.code.as_deref(), err.line), (Some("102"), Some(4)), "{}", err.message);
    let err = s.run(&run("SELECT nope FROM dbo.items", None), CancellationToken::new()).await.err().unwrap();
    assert_eq!(err.db.as_ref().and_then(|d| d.column.as_deref()), Some("nope"));

    let open = s.run(&run("BEGIN TRAN; UPDATE dbo.owners SET name = name", None), CancellationToken::new()).await.unwrap();
    assert!(open.last().unwrap().messages.iter().any(|m| m.message.contains("transacción abierta")));
}

#[tokio::test]
#[ignore]
async fn cancela_y_respeta_solo_lectura() {
    let s = setup().await;
    let cancel = CancellationToken::new();
    let c2 = cancel.clone();
    tokio::spawn(async move {
        tokio::time::sleep(std::time::Duration::from_millis(500)).await;
        c2.cancel();
    });
    let err = s.run(&run("WAITFOR DELAY '00:00:10'", None), cancel).await.err().unwrap();
    assert_eq!(err.code.as_deref(), Some("CANCELLED"));
    assert_eq!(s.run(&run("SELECT 1", None), CancellationToken::new()).await.unwrap()[0].rows[0], vec![json!(1)]);

    let mut ro = cfg(DB);
    ro.read_only = true;
    let r = MssqlDriver.open(ro).await.unwrap();
    for sql in ["DELETE FROM dbo.items", "SELECT * INTO copia FROM dbo.items", "EXEC('DROP TABLE dbo.items')"] {
        let err = r.run(&run(sql, None), CancellationToken::new()).await.err().unwrap();
        assert_eq!(err.code.as_deref(), Some("READ_ONLY"), "{sql}");
    }
    assert_eq!(r.run(&run("SELECT COUNT(*) FROM dbo.owners", None), CancellationToken::new()).await.unwrap()[0].rows[0], vec![json!(2)]);
    assert_eq!(r.connection_access(DB).await.unwrap().reason, Some(AccessReason::ReadOnlySetting));
}

#[tokio::test]
#[ignore]
async fn datos_de_tabla_con_filtros() {
    let s = setup().await;
    let req = TableDataRequest {
        database: DB.into(),
        schema: "dbo".into(),
        table: "items".into(),
        filters: vec![TableFilter { column: "status".into(), operator: "IN".into(), value: "active, inactive".into(), value2: None }],
        raw_where: None,
        order_by: Some(OrderBy { column: "name".into(), direction: "desc".into() }),
        limit: 10,
        offset: 0,
    };
    let page = s.table_data(&req, CancellationToken::new()).await.unwrap();
    assert_eq!(page.result.rows.len(), 10);
    assert!(total(&*s, &req).await > 3000);
    assert!(page.result.statement.contains("OFFSET 0 ROWS FETCH NEXT 10 ROWS ONLY"), "{}", page.result.statement);
    assert!(page.export_statement.contains("[status] IN (N'active', N'inactive')"), "{}", page.export_statement);
    let like = TableDataRequest {
        filters: vec![TableFilter { column: "name".into(), operator: "ILIKE".into(), value: "me%".into(), value2: None }],
        order_by: None,
        ..req
    };
    assert_eq!(s.table_data(&like, CancellationToken::new()).await.unwrap().result.rows.len(), 1);
}

#[tokio::test]
#[ignore]
async fn permisos_y_edicion_de_filas() {
    let s = setup().await;
    let access = s.table_access(DB, "dbo", "items").await.unwrap();
    assert!(access.editable, "{access:?}");
    assert_eq!(access.key_columns, ["id"]);
    for ro in ["id", "total", "raw"] {
        assert!(access.read_only_columns.iter().any(|c| c == ro), "{ro}: {access:?}");
    }
    let col = |n: &str| access.columns.iter().find(|c| c.name == n).unwrap().clone();
    assert_eq!(col("status").options.as_deref(), Some(&["active".to_string(), "inactive".to_string()][..]));
    assert_eq!(col("status").input, InputKind::Enum);
    assert_eq!(col("active").input, InputKind::Boolean);
    assert_eq!(col("seen").input, InputKind::DateTime);
    assert_eq!(col("stamp").input, InputKind::DateTimeTz);
    assert_eq!(col("price").input, InputKind::Number);
    assert_eq!(s.table_access(DB, "dbo", "v_items").await.unwrap().reason, Some(AccessReason::NotATable));

    let one = s
        .update_row(&update(
            "dbo",
            "items",
            json!({ "id": 1 }),
            json!({ "name": "Mesa", "seen": "2024-01-02 03:04:05.123", "active": true, "price": "12.50" }),
            json!({ "name": "Mesa grande", "seen": "2024-03-04 05:06:07", "active": "false", "price": null }),
        ))
        .await
        .unwrap();
    let at = |n: &str| one.columns.iter().position(|c| c.name == n).unwrap();
    assert_eq!((one.row[at("name")].clone(), one.row[at("seen")].clone(), one.row[at("active")].clone()), (json!("Mesa grande"), json!("2024-03-04 05:06:07"), json!(false)));
    assert_eq!(one.row[at("price")], Value::Null);
    assert!(one.statement.contains("SET [name] = N'Mesa grande'"), "{}", one.statement);

    // Ya no es «Mesa»: no se pisa.
    let stale = s.update_row(&update("dbo", "items", json!({ "id": 1 }), json!({ "name": "Mesa" }), json!({ "name": "Otra" }))).await.err().unwrap();
    assert_eq!(stale.code.as_deref(), Some("CONFLICT"), "{}", stale.message);

    // Varias filas: si una falla (CHECK), ninguna se guarda y se sabe cuál.
    let err = s
        .update_rows(&update_many(
            "dbo",
            "items",
            vec![
                (json!({ "id": 1 }), json!({ "name": "Mesa grande" }), json!({ "name": "Mesa 2" })),
                (json!({ "id": 2 }), json!({ "status": "inactive" }), json!({ "status": "roto" })),
            ],
        ))
        .await
        .err()
        .unwrap();
    assert_eq!((err.row, err.code.as_deref()), (Some(1), Some("547")), "{}", err.message);
    let name = s.run(&run("SELECT name FROM dbo.items WHERE id = 1", None), CancellationToken::new()).await.unwrap();
    assert_eq!(name[0].rows[0][0], json!("Mesa grande"));
}



#[tokio::test]
#[ignore]
async fn anade_y_borra_filas() {
    let s = setup().await;
    s.run(
        &run(
            "IF OBJECT_ID('dbo.notas') IS NOT NULL DROP TABLE dbo.notas;
             CREATE TABLE dbo.notas (id int IDENTITY PRIMARY KEY, texto nvarchar(20) NOT NULL, creada datetime2 DEFAULT SYSDATETIME());",
            None,
        ),
        CancellationToken::new(),
    )
    .await
    .unwrap();
    crate::modules::editing::testing::alta_y_baja(&s, DB, "dbo", "notas", false).await;
}

#[tokio::test]
#[ignore]
async fn explica_el_plan_sin_ejecutar() {
    let s = setup().await;
    let exec = |sql: &'static str| {
        let s = s.clone();
        async move { s.run(&run(sql, Some(1)), CancellationToken::new()).await }
    };
    let r = exec("EXPLAIN SELECT * FROM dbo.items WHERE id = 1").await.unwrap();
    assert_eq!(r.len(), 1);
    assert_eq!(r[0].columns[0].name, "StmtText");
    assert!(r[0].columns.iter().any(|c| c.name == "EstimateRows"));
    assert!(r[0].rows.len() > 1 && !r[0].truncated, "{:?}", r[0].rows);

    // Explicar un DELETE no borra, y la conexión siguiente ejecuta de verdad (no sigue en modo plan).
    exec("EXPLAIN DELETE FROM dbo.items").await.unwrap();
    assert_eq!(exec("SELECT COUNT(*) FROM dbo.items").await.unwrap()[0].rows[0][0], json!(3002));

    let err = exec("EXPLAIN\nSELECT *\nFROMM dbo.items").await.err().unwrap();
    assert_eq!(err.line, Some(3), "{}", err.message);
    assert_eq!(exec("SELECT 7").await.unwrap()[0].rows[0][0], json!(7));

    let ro = MssqlDriver.open(ConnectConfig { read_only: true, ..cfg(DB) }).await.unwrap();
    assert!(ro.run(&run("EXPLAIN SELECT 1", None), CancellationToken::new()).await.is_ok());
    let err = ro.run(&run("EXPLAIN DELETE FROM dbo.items", None), CancellationToken::new()).await.err().unwrap();
    assert_eq!(err.code.as_deref(), Some("READ_ONLY"));
}

/// Una transacción que el script deja abierta se deshace y se avisa (ver `drivers::tx_tests`).
#[tokio::test]
#[ignore]
async fn transaccion_abierta_se_deshace_y_avisa() {
    setup().await.close().await;
    let (a, b) = (MssqlDriver.open(cfg(DB)).await.unwrap(), MssqlDriver.open(cfg(DB)).await.unwrap());
    crate::infrastructure::drivers::tx_tests::check(a, b, "begin tran").await;
}

#[tokio::test]
#[ignore]
async fn print_y_avisos() {
    let s = MssqlDriver.open(cfg(DB)).await.unwrap();
    let texts = |ms: &[crate::modules::shared::db_message::DbMessage]| ms.iter().map(|m| m.message.clone()).collect::<Vec<_>>();
    let sql = "PRINT 'antes'; SELECT 1 AS a; PRINT N'en medio ñ'; SELECT 2 AS b; RAISERROR('aviso %d', 10, 1, 7) WITH NOWAIT;\nGO\nUSE nodidb; PRINT 'Begin transaction'";
    let r = s.run(&run(sql, None), CancellationToken::new()).await.unwrap();
    let said: Vec<Vec<String>> = r.iter().map(|x| texts(&x.messages)).collect();
    assert_eq!(said, [vec!["antes".to_string(), "en medio ñ".into()], vec!["aviso 7".into()], vec!["Begin transaction".into()]]);
    let e = s.run(&run("PRINT 'hasta aquí'; SELECT 1/0", None), CancellationToken::new()).await.err().unwrap();
    assert_eq!(texts(&e.notices), ["hasta aquí"]);
}

#[tokio::test]
#[ignore]
async fn money_y_real_exactos() {
    let s = MssqlDriver.open(cfg(DB)).await.unwrap();
    let script = "IF OBJECT_ID('dbo.importes') IS NOT NULL DROP TABLE dbo.importes;
        CREATE TABLE dbo.importes (id int PRIMARY KEY, m money NULL, s smallmoney NULL, r real NULL);
        INSERT INTO dbo.importes VALUES (1, 922337203685477.5807, 12.5, 0.1), (2, NULL, -0.0001, 3.4e10);";
    s.run(&run(script, None), CancellationToken::new()).await.unwrap();
    let view = TableDataRequest { database: DB.into(), schema: "dbo".into(), table: "importes".into(), filters: vec![], raw_where: None, order_by: None, limit: 10, offset: 0 };
    let page = s.table_data(&view, CancellationToken::new()).await.unwrap();
    assert_eq!(json!(page.result.rows), json!([[1, "922337203685477.5807", "12.5000", 0.1], [2, null, "-0.0001", 3.4e10]]));
    assert_eq!(page.result.columns[1].data_type, "money");
    assert!(page.result.statement.starts_with("SELECT *\n") && page.export_statement.contains("decimal(19,4)"), "{}", page.export_statement);
    // En el editor, avisa si no puede ser exacto.
    let r = s.run(&run("SELECT m, s FROM dbo.importes; SELECT CAST(12.5 AS money) AS m", None), CancellationToken::new()).await.unwrap();
    assert_eq!((r[0].messages.len(), r[1].messages.len(), &r[1].rows[0][0]), (1, 0, &json!("12.5000")));
    // Guardar compara con lo que enseñó el visor.
    let saved = s.update_row(&update("dbo", "importes", json!({ "id": 1 }), json!({ "m": "922337203685477.5807" }), json!({ "m": "1.2345" }))).await.unwrap();
    assert_eq!(saved.row[1], json!("1.2345"));
    s.run(&run("DROP TABLE dbo.importes", None), CancellationToken::new()).await.unwrap();
}

/// Exportar a SQL y volver a cargarlo deja las mismas filas.
#[tokio::test]
#[ignore]
async fn el_sql_exportado_se_puede_volver_a_cargar() {
    let s = setup().await;
    let exec = |sql: &'static str| {
        let s = s.clone();
        async move { s.run(&RunQueryRequest { database: String::new(), sql: sql.into(), limit: None, offset: 0, timeout_sec: None }, CancellationToken::new()).await.unwrap() }
    };
    exec("drop table if exists dbo.nodidb_vuelta;
          create table dbo.nodidb_vuelta (id int primary key, b bit, t nvarchar(max), v varchar(20), bi varbinary(10), d decimal(38, 5), dt datetime2(7),
            dto datetimeoffset(3), ti time(7), da date, u uniqueidentifier, f float, bg bigint, x xml, old datetime)").await;
    exec("insert into dbo.nodidb_vuelta values
            (1, 1, N'it''s \\ \"q\" 😀 ñ' + char(10) + 'dos', 'x\\y', 0x00ff27, 123456789012345678901234567890123.12345, '2024-01-02 03:04:05.6789012',
             '2024-01-02 03:04:05.678 -05:00', '12:30:00.1234567', '2024-01-02', '61f0c404-5cb3-11e7-907b-a6006ad3dba0', 1.5e-7, 9223372036854775807, '<a>1</a>',
             '2024-01-02T03:04:05.677'),
            (2, 0, '', '', 0x, 0, null, null, null, null, null, null, null, null, null),
            (3, null, null, null, null, null, null, null, null, null, null, null, null, null, null)").await;
    let text = "select concat_ws('|', id, b, t, v, convert(varchar(50), bi, 1), d, convert(varchar(50), dt, 121), convert(varchar(50), dto, 121), ti, da, u,
                convert(varchar(50), f, 3), bg, convert(nvarchar(max), x), convert(varchar(50), old, 121)) from dbo.nodidb_vuelta order by id";
    crate::modules::export::testing::round_trip(s.clone(), "", &["dbo", "nodidb_vuelta"], "id", text).await;
    exec("drop table dbo.nodidb_vuelta").await;
}

/// Lo que el visor deja de necesitar no sigue corriendo en el servidor.
#[tokio::test]
#[ignore]
async fn el_visor_para_en_el_servidor() {
    let s = setup().await;
    let slow = "(select count_big(*) from sys.all_columns a cross join sys.all_columns b cross join sys.all_columns c where a.name > b.name and c.name < a.name) > -1";
    let running = "select count(*) from sys.dm_exec_requests r cross apply sys.dm_exec_sql_text(r.sql_handle) t where t.text like '%all_columns a cross%' and r.session_id <> @@spid";
    stops(s, DB, "dbo", "items", slow, running).await;
}
