//! Exportar un resultado completo a archivo (CSV, TSV, JSON, SQL, Markdown o Excel), leyendo por lotes con
//! `DbSession::stream`: no se carga entero en memoria y se puede cancelar. Cada formato es una estrategia en
//! `formats/` (registro en `formats::writer`).

pub mod dtos;
mod formats;

use std::sync::Arc;
use std::time::Instant;

use serde_json::Value;
use tokio_util::sync::CancellationToken;

use crate::modules::query::cells::Cells;
use crate::modules::query::dtos::ColumnMeta;
use crate::modules::shared::errors::AppError;
use crate::modules::shared::ports::{DbSession, RowSink};
use crate::modules::shared::i18n::t;
use dtos::{ExportRequest, ExportSummary};
use formats::FormatWriter;

/// Final del nombre mientras se escribe.
const PART: &str = ".nodidb-part";

pub struct Export {
    pub session: Arc<dyn DbSession>,
}

impl Export {
    /// `progress(filas)` se llama tras cada lote. Si falla o se cancela, se borra lo escrito a medias.
    pub async fn execute(
        &self,
        req: &ExportRequest,
        cancel: CancellationToken,
        progress: impl FnMut(u64) + Send,
    ) -> Result<ExportSummary, AppError> {
        let started = Instant::now();
        // Se escribe al lado y se cambia de nombre al terminar: si falla, el archivo que hubiera sigue como estaba.
        let target = std::fs::canonicalize(&req.path).unwrap_or_else(|_| req.path.clone().into());
        let part = format!("{}{PART}", target.display());
        let writer = formats::writer(&ExportRequest { path: part.clone(), ..req.clone() }, self.session.clone())?;
        let mut sink = Sink { writer: Some(writer), rows: 0, progress, cancel: cancel.clone() };
        let streamed = self.session.stream(&req.database, &req.sql, cancel, &mut sink).await;
        let finished = match (streamed, sink.writer.take()) {
            (Ok(rows), Some(writer)) => match finish(writer).await {
                Ok(()) => std::fs::rename(&part, &target).map(|_| rows).map_err(formats::io_error),
                Err(e) => Err(e),
            },
            (Err(e), _) => Err(e),
            (Ok(_), None) => Err(AppError::new(t!("export.theExportDidntComplete"))),
        };
        match finished {
            Ok(rows) => {
                let bytes = std::fs::metadata(&req.path).map(|m| m.len()).unwrap_or(0);
                Ok(ExportSummary { rows, bytes, path: req.path.clone(), duration_ms: started.elapsed().as_millis() as u64 })
            }
            Err(e) => {
                let _ = std::fs::remove_file(&part);
                Err(e)
            }
        }
    }
}

/// Cerrar el archivo puede tardar (Excel lo comprime al final): en un hilo aparte.
async fn finish(writer: Box<dyn FormatWriter>) -> Result<(), AppError> {
    tokio::task::spawn_blocking(move || writer.finish())
        .await
        .map_err(|e| AppError::new(t!("export.theExportWasInterrupted", e = e)))?
}

struct Sink<P> {
    writer: Option<Box<dyn FormatWriter>>,
    rows: u64,
    progress: P,
    /// Se mira en cada lote: así para enseguida con cualquier driver.
    cancel: CancellationToken,
}

impl<P: FnMut(u64) + Send> RowSink for Sink<P> {
    fn cells(&self) -> Cells {
        Cells::full()
    }

    fn columns(&mut self, columns: &[ColumnMeta]) -> Result<(), AppError> {
        self.writer.as_mut().map_or(Ok(()), |w| w.begin(columns))
    }

    fn rows(&mut self, rows: Vec<Vec<Value>>) -> Result<(), AppError> {
        if self.cancel.is_cancelled() {
            return Err(AppError::cancelled());
        }
        if let Some(w) = self.writer.as_mut() {
            w.rows(&rows)?;
        }
        self.rows += rows.len() as u64;
        (self.progress)(self.rows);
        Ok(())
    }
}

#[cfg(test)]
pub mod testing;
#[cfg(test)]
mod tests;
