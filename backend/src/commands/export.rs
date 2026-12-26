//! Exportar resultados completos a archivo. El progreso llega al frontend con el evento `export-progress`
//! (`{ exportId, rows }`); se cancela con `cancel_query` usando el `exportId`.

use serde_json::json;
use tauri::{AppHandle, Emitter, State};

use crate::app::AppState;
use crate::modules::export::dtos::{ExportRequest, ExportSummary};
use crate::modules::export::Export;
use crate::modules::shared::errors::AppError;

#[tauri::command]
pub async fn export_data(app: AppHandle, state: State<'_, AppState>, request: ExportRequest) -> Result<ExportSummary, AppError> {
    let session = state.session(&request.connection_id).await?;
    let cancel = state.runs.start(&request.export_id);
    let id = request.export_id.clone();
    let result = Export { session }
        .execute(&request, cancel, |rows| {
            let _ = app.emit("export-progress", json!({ "exportId": id, "rows": rows }));
        })
        .await;
    state.runs.finish(&request.export_id);
    result
}
