//! El candado de solo lectura no se salta desde el SQL: editor, filtro libre del visor, exportar y agentes. Contra el SQL Server de `docker/compose.yaml`:
//! `cargo test -- --ignored drivers::mssql::lock_tests`.

use std::sync::Arc;

use serde_json::json;
use tokio_util::sync::CancellationToken;

use super::tests::{cfg, run, setup, DB};
use super::MssqlDriver;
use crate::modules::query::dtos::{ColumnMeta, TableDataRequest};
use crate::modules::query::totals::testing::total;
use crate::modules::shared::errors::AppError;
use crate::modules::shared::ports::{DbDriver, DbSession, RowSink};

struct Count(u64);

impl RowSink for Count {
    fn columns(&mut self, _: &[ColumnMeta]) -> Result<(), AppError> {
        Ok(())
    }
    fn rows(&mut self, rows: Vec<Vec<serde_json::Value>>) -> Result<(), AppError> {
        self.0 += rows.len() as u64;
        Ok(())
    }
}

#[tokio::test]
#[ignore]
async fn exportar_y_agentes_no_escriben_aunque_el_sql_lo_intente() {
    let s = setup().await;
    // Un COMMIT cerraría la transacción que se deshace: lo que escribe ni se envía.
    for sql in [
        "COMMIT DELETE FROM dbo.owners SELECT 1",
        "COMMIT; DELETE FROM dbo.owners; SELECT 1",
        "SELECT * INTO dbo.copia FROM dbo.owners",
        "COMMIT EXEC('DELETE FROM dbo.owners') SELECT 1",
    ] {
        let err = s.stream("", sql, CancellationToken::new(), &mut Count(0)).await.err().unwrap_or_else(|| panic!("debió fallar: {sql}"));
        assert_eq!(err.code.as_deref(), Some("READ_ONLY"), "{sql}: {}", err.message);
    }
    let left = s.run(&run("SELECT COUNT(*) FROM dbo.owners", None), CancellationToken::new()).await.unwrap();
    assert_eq!(left[0].rows[0], vec![json!(2)]);
    // Leer sigue funcionando.
    let mut all = Count(0);
    assert_eq!(s.stream("", "SELECT id, name FROM dbo.owners", CancellationToken::new(), &mut all).await.unwrap(), 2);
}

/// Un filtro libre (`raw_where`) con este texto sobre `dbo.candado`.
fn filter(raw: &str) -> TableDataRequest {
    TableDataRequest {
        database: DB.into(),
        schema: "dbo".into(),
        table: "candado".into(),
        filters: Vec::new(),
        raw_where: Some(raw.into()),
        order_by: None,
        limit: 10,
        offset: 0,
    }
}

/// Una tabla sin claves foráneas: nada, salvo el candado, impide vaciarla.
async fn locked() -> Arc<dyn DbSession> {
    let s = setup().await;
    let sql = "DROP TABLE IF EXISTS dbo.candado; CREATE TABLE dbo.candado (id int PRIMARY KEY, name nvarchar(50)); INSERT INTO dbo.candado VALUES (1, N'Ana'), (2, N'Luis')";
    s.run(&run(sql, None), CancellationToken::new()).await.unwrap();
    s
}

async fn left(s: &Arc<dyn DbSession>) -> serde_json::Value {
    s.run(&run("SELECT COUNT(*) FROM dbo.candado", None), CancellationToken::new()).await.unwrap()[0].rows[0][0].clone()
}

#[tokio::test]
#[ignore]
async fn el_filtro_libre_no_cuela_otra_sentencia() {
    let rw = locked().await;
    let mut ro_cfg = cfg(DB);
    ro_cfg.read_only = true;
    let ro = MssqlDriver.open(ro_cfg).await.unwrap();
    // Tampoco en una conexión que escribe: un filtro solo filtra.
    for s in [&ro, &rw] {
        for raw in [
            "1 = 1); DELETE FROM dbo.candado; SELECT (1",
            "1 = 1) DELETE FROM dbo.candado WHERE (1 = 1",
            "1 = 1); COMMIT; DELETE FROM dbo.candado; SELECT * FROM dbo.candado WHERE (1 = 1",
            "1 = 1) EXEC('DELETE FROM dbo.candado') SELECT (1",
            "1 = 1 --\n) DELETE FROM dbo.candado WHERE (1 = 1",
            "1 = 1 --\r) DELETE FROM dbo.candado WHERE (1 = 1",
        ] {
            let r = s.table_data(&filter(raw), CancellationToken::new()).await;
            assert_eq!(left(&rw).await, json!(2), "borró: {raw}");
            assert!(r.is_err(), "debió fallar: {raw}");
        }
    }
    // Filtrar de verdad sigue funcionando, y un error no deja una transacción abierta en el pool.
    for raw in ["name = N'Ana'", "(id = 1) OR name IN (SELECT 'a);b' WHERE 1 = 0)", "name <> 'delete; x' AND id < 2 /* ) */"] {
        let page = ro.table_data(&filter(raw), CancellationToken::new()).await.unwrap_or_else(|e| panic!("{raw}: {}", e.message));
        assert_eq!((page.result.rows.len(), total(&*ro, &filter(raw)).await), (1, 1), "{raw}");
    }
    assert!(ro.table_data(&filter("no_existe = 1"), CancellationToken::new()).await.is_err());
    let open = ro.run(&run("SELECT @@TRANCOUNT", None), CancellationToken::new()).await.unwrap();
    assert_eq!(open[0].rows[0][0], json!(1), "solo la transacción que se deshace");
}

#[tokio::test]
#[ignore]
async fn el_editor_en_solo_lectura_no_deja_ejecutar_procedimientos_ni_cerrar_la_transaccion() {
    let rw = locked().await;
    for sql in [
        "CREATE OR ALTER PROCEDURE dbo.vaciar @x int = 1 AS DELETE FROM dbo.candado",
        "IF OBJECT_ID('dbo.turnos') IS NULL CREATE SEQUENCE dbo.turnos START WITH 1",
    ] {
        rw.run(&run(sql, None), CancellationToken::new()).await.unwrap();
    }
    let mut ro_cfg = cfg(DB);
    ro_cfg.read_only = true;
    let ro = MssqlDriver.open(ro_cfg).await.unwrap();
    for sql in [
        "dbo.vaciar",
        "dbo.vaciar 1",
        "[dbo].[vaciar] @x = 1",
        "\"dbo\".\"vaciar\" 'uno'",
        "/* nota */ -- otra\n vaciar 1",
        "sp_rename 'dbo.candado', 'otros'",
        "COMMIT",
        "SELECT 1; COMMIT; SELECT 2",
        "ROLLBACK TRANSACTION SELECT 1",
        "SELECT 0xUPDATE dbo.candado SET name = 'x'",
        "SELECT 1eDELETE FROM dbo.candado",
        "SELECT 1e5DELETE FROM dbo.candado",
        "SELECT 1 --\rDELETE FROM dbo.candado",
        "SELECT NEXT VALUE FOR dbo.turnos",
    ] {
        let r = ro.run(&run(sql, None), CancellationToken::new()).await;
        assert_eq!(left(&rw).await, json!(2), "borró: {sql}");
        let err = r.err().unwrap_or_else(|| panic!("debió fallar: {sql}"));
        assert_eq!(err.code.as_deref(), Some("READ_ONLY"), "{sql}: {}", err.message);
        let err = ro.stream(DB, sql, CancellationToken::new(), &mut Count(0)).await.err().unwrap_or_else(|| panic!("debió fallar al exportar: {sql}"));
        assert_eq!(err.code.as_deref(), Some("READ_ONLY"), "{sql}: {}", err.message);
    }
    // Cada lote de un script se mira por separado (exportar envía uno solo: ahí `GO` no separa nada).
    let err = ro.run(&run("SELECT 1\nGO\nvaciar 1", None), CancellationToken::new()).await.err().unwrap();
    assert_eq!(err.code.as_deref(), Some("READ_ONLY"), "{}", err.message);
    assert_eq!(left(&rw).await, json!(2));
    // Leer sigue funcionando, con variables, CTE, IF y nivel de aislamiento.
    for sql in [
        "DECLARE @n int = 1; SELECT * FROM dbo.candado WHERE id = @n",
        ";WITH x AS (SELECT 1 AS a) SELECT a FROM x",
        "(SELECT 1 AS a) UNION ALL (SELECT 0xDBCC)",
        "IF 1 = 1 SELECT 1 ELSE SELECT 2",
        "SET TRANSACTION ISOLATION LEVEL READ UNCOMMITTED; SELECT 1.5e3, [commit] FROM (SELECT 1 AS [commit]) t",
    ] {
        ro.run(&run(sql, None), CancellationToken::new()).await.unwrap_or_else(|e| panic!("{sql}: {}", e.message));
    }
}

/// El visor de tabla solo lee: una condición libre (la que manda un agente de IA con `open_table`) que escribe o
/// ejecuta código ni se envía. Las palabras dentro de cadenas no cuentan.
#[tokio::test]
#[ignore]
async fn el_filtro_libre_del_visor_no_escribe() {
    let s = setup().await;
    let req = |raw: &str| TableDataRequest {
        database: DB.into(),
        schema: "dbo".into(),
        table: "items".into(),
        filters: Vec::new(),
        raw_where: Some(raw.into()),
        order_by: None,
        limit: 10,
        offset: 0,
    };
    for raw in [
        "EXISTS (SELECT 1 FROM OPENQUERY(srv, 'DELETE FROM dbo.items'))",
        "1 = 1) EXEC('DELETE FROM dbo.items') SELECT * FROM dbo.items WHERE (1 = 1",
    ] {
        let err = s.table_data(&req(raw), CancellationToken::new()).await.err().unwrap_or_else(|| panic!("debió fallar: {raw}"));
        assert_eq!(err.code.as_deref(), Some("VALIDATION"), "{raw}: {}", err.message);
    }
    assert!(s.table_data(&req("name <> 'insert into'"), CancellationToken::new()).await.is_ok());
}
