pub mod agents;
pub mod app;
pub mod connections;
pub mod diagrams;
pub mod editing;
pub mod explorer;
pub mod export;
pub mod history;
pub mod query;
pub mod saved_queries;

use crate::modules::shared::errors::AppError;
use crate::modules::shared::i18n::t;

/// Ejecuta trabajo que bloquea (llavero del sistema, que puede esperar a que el usuario responda a un aviso) en
/// un hilo aparte: ni la ventana ni el resto de comandos se quedan esperando.
pub(crate) async fn blocking<T, F>(job: F) -> Result<T, AppError>
where
    T: Send + 'static,
    F: FnOnce() -> Result<T, AppError> + Send + 'static,
{
    tauri::async_runtime::spawn_blocking(job)
        .await
        .map_err(|e| AppError::new(t!("app.theOperationWasInterrupted", e = e)).with_code("INTERNAL"))?
}
