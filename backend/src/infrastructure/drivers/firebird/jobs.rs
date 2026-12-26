//! Trabajos sobre una conexión de Firebird en un hilo aparte (el crate es síncrono). Al cancelar o pasar el tiempo
//! máximo se manda la cancelación al servidor (`fb_cancel_raise`): la consulta para y la conexión sigue sirviendo.

use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex};
use std::time::Duration;

use rsfbclient::{SimpleConnection, StatementCancelHandle};
use tokio_util::sync::CancellationToken;

use super::session::{SharedLink, Slot};
use super::{errors, join_error, run};
use crate::infrastructure::drivers::liveness::stopped;
use crate::modules::shared::errors::AppError;
use crate::modules::shared::i18n::t;

pub fn closed() -> AppError {
    AppError::new(t!("driver.theConnectionToFirebirdIsClosed")).with_code("CLOSED")
}

/// Bloquea la conexión y ejecuta `f` con ella (`on_start` recibe la conexión antes, para instalar la cancelación).
pub fn use_conn<T>(
    conn: &SharedLink,
    on_start: impl FnOnce(&mut SimpleConnection) -> Result<(), AppError>,
    f: impl FnOnce(&mut run::Conn) -> Result<T, AppError>,
) -> Result<T, AppError> {
    let mut guard = conn.lock().unwrap_or_else(|e| e.into_inner());
    let sc = guard.live()?;
    on_start(sc)?;
    let result = f(sc.as_pure_rust_mut().ok_or_else(closed)?);
    if result.as_ref().is_err_and(|e| e.code.as_deref() == Some("CONNECTION")) {
        guard.lost();
    }
    guard.done();
    result
}

/// Ejecuta `f` con la conexión de `slot`; se cancela en el servidor al cancelar `cancel` o al pasar `timeout_sec` (0 = sin límite).
pub async fn cancellable<T: Send + 'static>(
    slot: Arc<Slot>,
    timeout_sec: u64,
    cancel: CancellationToken,
    f: impl FnOnce(&mut run::Conn) -> Result<T, AppError> + Send + 'static,
) -> Result<T, AppError> {
    // Por llamada: el aviso de parar y el handle de cancelación de esta consulta. El trabajo instala el handle y
    // luego mira el aviso; aquí se pone el aviso y luego se mira el handle: uno de los dos ve al otro.
    let stop = Arc::new(AtomicBool::new(false));
    let handle: Arc<Mutex<Option<StatementCancelHandle>>> = Arc::default();
    let (job_stop, job_handle) = (stop.clone(), handle.clone());
    let conn = slot.ready().await.ok_or_else(closed)?;
    let job = tokio::task::spawn_blocking(move || {
        let installed = job_handle.clone();
        let result = use_conn(
            &conn,
            |sc| {
                let h = sc.statement_cancel_handle().map_err(errors::fb_error)?;
                *installed.lock().unwrap_or_else(|e| e.into_inner()) = Some(h);
                if job_stop.load(Ordering::SeqCst) {
                    return Err(AppError::new(t!("driver.queryCanceled")).with_code(errors::CANCELLED));
                }
                Ok(())
            },
            f,
        );
        if let Some(h) = job_handle.lock().unwrap_or_else(|e| e.into_inner()).take() {
            h.revoke();
        }
        result
    });
    tokio::pin!(job);
    let limit = async {
        if timeout_sec == 0 {
            std::future::pending::<()>().await
        } else {
            tokio::time::sleep(Duration::from_secs(timeout_sec)).await
        }
    };
    let timed_out = tokio::select! {
        r = &mut job => return r.map_err(join_error)?,
        _ = cancel.cancelled() => false,
        _ = limit => true,
    };
    stop.store(true, Ordering::SeqCst);
    let raise = || async {
        if let Some(h) = handle.lock().unwrap_or_else(|e| e.into_inner()).as_ref() {
            let _ = h.request();
        }
    };
    let result = match stopped(job, raise).await {
        Some(r) => r.map_err(join_error)?,
        // La red murió: ni la consulta ni su cancelación llegarán.
        None => {
            slot.abandon();
            Err(AppError::new(t!("driver.queryCanceled")).with_code(errors::CANCELLED))
        }
    };
    match result {
        Err(e) if timed_out && e.code.as_deref() == Some(errors::CANCELLED) => {
            Err(AppError::new(t!("driver.theQueryExceededTheTimeLimit", timeout_sec = timeout_sec)).with_code("TIMEOUT"))
        }
        other => other,
    }
}
