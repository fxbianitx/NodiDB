//! Total de filas del visor de tabla. Se pide aparte de la página, porque puede costar mucho más que ella: con un filtro sin
//! índice, contar recorre la tabla entera. Por eso para al llegar a `COUNT_CAP` filas o a los `COUNT_TIME`, salvo que el
//! usuario pida contarlas todas.

use std::sync::Arc;
use std::time::Duration;

use serde::Serialize;
use tokio_util::sync::CancellationToken;

use super::dtos::TableDataRequest;
use crate::modules::shared::errors::AppError;
use crate::modules::shared::ports::DbSession;

/// Hasta aquí se cuenta exacto. Sin filtros, desde aquí vale la estimación del servidor.
pub const COUNT_CAP: i64 = 200_000;
const COUNT_TIME: Duration = Duration::from_secs(3);

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub enum TotalKind {
    Exact,
    /// La del catálogo del servidor.
    Estimate,
    /// Hay más de `rows` (0: no dio tiempo a saberlo).
    MoreThan,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct RowTotal {
    pub rows: i64,
    pub kind: TotalKind,
}

impl RowTotal {
    pub fn exact(rows: i64) -> Self {
        Self { rows, kind: TotalKind::Exact }
    }

    pub fn estimate(rows: i64) -> Self {
        Self { rows, kind: TotalKind::Estimate }
    }

    /// Lo que dio una consulta que para en `cap + 1` filas.
    pub fn counted(rows: i64, cap: Option<i64>) -> Self {
        match cap {
            Some(cap) if rows > cap => Self { rows: cap, kind: TotalKind::MoreThan },
            _ => Self::exact(rows),
        }
    }
}

/// `SELECT count(*)` de `from_where` (`"t" WHERE …`), que con `cap` deja de leer en cuanto lo pasa. Para motores con `LIMIT`.
pub fn count_sql(from_where: &str, cap: Option<i64>) -> String {
    match cap {
        Some(cap) => format!("SELECT count(*) FROM (SELECT 1 AS x FROM {from_where} LIMIT {}) q", cap + 1),
        None => format!("SELECT count(*) FROM {from_where}"),
    }
}

/// `all`: contarlas todas, sin tope y con el tiempo máximo de la conexión.
pub async fn count_table(session: Arc<dyn DbSession>, req: TableDataRequest, all: bool, cancel: CancellationToken) -> Result<RowTotal, AppError> {
    count_within(session, req, all, cancel, COUNT_TIME).await
}

async fn count_within(session: Arc<dyn DbSession>, req: TableDataRequest, all: bool, cancel: CancellationToken, time: Duration) -> Result<RowTotal, AppError> {
    let stop = CancellationToken::new();
    let token = stop.clone();
    // En su propia tarea: al parar, la orden de cancelar llega al servidor sin hacer esperar a la interfaz.
    let count = tokio::spawn(async move { session.table_count(&req, (!all).then_some(COUNT_CAP), token).await });
    let limit = async {
        if all { std::future::pending::<()>().await } else { tokio::time::sleep(time).await }
    };
    let stopped = tokio::select! {
        r = count => return r.map_err(|e| AppError::new(e.to_string()))?,
        _ = cancel.cancelled() => Err(AppError::cancelled()),
        _ = limit => Ok(RowTotal { rows: 0, kind: TotalKind::MoreThan }),
    };
    stop.cancel();
    stopped
}

#[cfg(test)]
pub mod testing {
    use std::time::Instant;

    use super::*;
    use crate::modules::query::dtos::RunQueryRequest;

    /// Total sin tope, para comprobar los filtros de cada motor.
    pub async fn total(s: &dyn DbSession, req: &TableDataRequest) -> i64 {
        let all = s.table_count(req, None, CancellationToken::new()).await.unwrap();
        let capped = s.table_count(req, Some(1), CancellationToken::new()).await.unwrap();
        match capped.kind {
            TotalKind::Exact => assert_eq!(capped, all),
            _ => assert!(all.rows > 1, "{all:?} {capped:?}"),
        }
        all.rows
    }

    /// Una lectura lenta (`slow`, una condición que tarda en cada fila) se para sola al pasar el tiempo del recuento y al
    /// cancelarla, y no sigue en el servidor: `running` cuenta las que quedan en él.
    pub async fn stops(s: Arc<dyn DbSession>, database: &str, schema: &str, table: &str, slow: &str, running: &str) {
        let req = TableDataRequest {
            database: database.into(),
            schema: schema.into(),
            table: table.into(),
            filters: Vec::new(),
            raw_where: Some(slow.into()),
            order_by: None,
            limit: 100,
            offset: 0,
        };
        let left = || async {
            let probe = RunQueryRequest { database: database.into(), sql: running.into(), limit: None, offset: 0, timeout_sec: Some(20) };
            let r = s.run(&probe, CancellationToken::new()).await.unwrap();
            r[0].rows[0][0].to_string().trim_matches('"').parse::<i64>().unwrap()
        };
        let left = &left;
        let gone = |what: &'static str| async move {
            let since = Instant::now();
            while left().await > 0 {
                assert!(since.elapsed() < Duration::from_secs(5), "{what}: sigue en el servidor");
                tokio::time::sleep(Duration::from_millis(100)).await;
            }
        };
        // Se le acaba el tiempo.
        let since = Instant::now();
        let total = count_within(s.clone(), req.clone(), false, CancellationToken::new(), Duration::from_millis(600)).await.unwrap();
        assert_eq!((total.rows, total.kind), (0, TotalKind::MoreThan));
        assert!(since.elapsed() < Duration::from_millis(1500), "{:?}", since.elapsed());
        gone("recuento sin tiempo").await;
        // Se cancela, el recuento y la página.
        for page in [false, true] {
            let cancel = CancellationToken::new();
            let (s, req, token) = (s.clone(), req.clone(), cancel.clone());
            let job = tokio::spawn(async move {
                if page { s.table_data(&req, token).await.err() } else { count_table(s, req, true, token).await.err() }
            });
            tokio::time::sleep(Duration::from_millis(600)).await;
            assert!(!job.is_finished(), "la condición no es lenta");
            // Con una sola conexión no se puede mirar mientras corre.
            assert!(running.starts_with("select 0") || left().await > 0, "no se ve en el servidor");
            let since = Instant::now();
            cancel.cancel();
            assert_eq!(job.await.unwrap().and_then(|e| e.code).as_deref(), Some("CANCELLED"));
            assert!(since.elapsed() < Duration::from_secs(5), "{:?}", since.elapsed());
            gone(if page { "página" } else { "recuento" }).await;
        }
    }

    /// Cancelar en cualquier instante para la lectura, también si la orden llega entre dos de sus consultas.
    pub async fn para_en_cualquier_momento(s: Arc<dyn DbSession>, database: &str, schema: &str, table: &str, slow: &str) {
        for i in 0..40u64 {
            let req = TableDataRequest {
                database: database.into(), schema: schema.into(), table: table.into(), filters: Vec::new(), raw_where: Some(slow.into()),
                order_by: None, limit: 10, offset: 0,
            };
            let (s, cancel) = (s.clone(), CancellationToken::new());
            let token = cancel.clone();
            let job = tokio::spawn(async move { s.table_data(&req, token).await.err().and_then(|e| e.code) });
            tokio::time::sleep(Duration::from_micros(i * 150)).await;
            cancel.cancel();
            match tokio::time::timeout(Duration::from_secs(4), job).await {
                Ok(code) => assert_eq!(code.unwrap().as_deref(), Some("CANCELLED"), "vuelta {i}"),
                Err(_) => panic!("vuelta {i}: sigue corriendo tras cancelarla"),
            }
        }
    }

    /// Conexión única: cancelar una página que aún espera no corta la consulta del editor que tiene el turno.
    pub async fn espera_su_turno(s: Arc<dyn DbSession>, schema: &str, table: &str, slow: &str) {
        let editor = {
            let (s, sql) = (s.clone(), slow.to_string());
            tokio::spawn(async move { s.run(&RunQueryRequest { database: String::new(), sql, limit: None, offset: 0, timeout_sec: None }, CancellationToken::new()).await })
        };
        tokio::time::sleep(Duration::from_millis(100)).await;
        assert!(!editor.is_finished(), "la consulta no es lenta");
        let cancel = CancellationToken::new();
        let req = TableDataRequest {
            database: String::new(), schema: schema.into(), table: table.into(), filters: Vec::new(), raw_where: None, order_by: None, limit: 1, offset: 0,
        };
        let page = { let (s, token) = (s.clone(), cancel.clone()); tokio::spawn(async move { s.table_data(&req, token).await }) };
        tokio::time::sleep(Duration::from_millis(50)).await;
        cancel.cancel();
        assert_eq!(page.await.unwrap().err().and_then(|e| e.code).as_deref(), Some("CANCELLED"));
        assert!(!editor.is_finished());
        editor.await.unwrap().unwrap_or_else(|e| panic!("cortó la del editor: {}", e.message));
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn tope_y_sql() {
        assert_eq!(RowTotal::counted(5, Some(5)), RowTotal::exact(5));
        assert_eq!(RowTotal::counted(6, Some(5)), RowTotal { rows: 5, kind: TotalKind::MoreThan });
        assert_eq!(RowTotal::counted(6, None), RowTotal::exact(6));
        assert_eq!(count_sql("t WHERE a", Some(5)), "SELECT count(*) FROM (SELECT 1 AS x FROM t WHERE a LIMIT 6) q");
    }
}
