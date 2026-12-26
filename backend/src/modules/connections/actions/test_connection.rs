use serde::Serialize;

use super::secrets::gather_secrets;
use crate::modules::connections::config::connect_config;
use crate::modules::connections::dtos::ConnectionDraft;
use crate::modules::shared::errors::AppError;
use crate::modules::shared::ports::{ConnectionRepository, CredentialStore, DriverRegistry};

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct TestConnectionResult {
    pub ok: bool,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub latency_ms: Option<u64>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub server_version: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub message: Option<String>,
    /// Error completo (código y mensaje estructurado del motor) para explicarlo en el formulario.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub error: Option<AppError>,
}

/// Prueba el formulario sin guardarlo. Usa los secretos escritos y, al editar, los del llavero.
/// Motor sin driver → `NO_DRIVER` (el frontend lo muestra como «Motor aún no disponible»).
pub struct TestConnection<'a> {
    pub repo: &'a dyn ConnectionRepository,
    pub secrets: &'a dyn CredentialStore,
    pub drivers: &'a dyn DriverRegistry,
}

impl TestConnection<'_> {
    pub async fn execute(&self, draft: ConnectionDraft) -> Result<TestConnectionResult, AppError> {
        let driver = self.drivers.driver(&draft.engine).ok_or_else(|| AppError::no_driver(&draft.engine))?;
        let saved = match &draft.id {
            Some(id) => self.repo.find(id)?.map(|c| c.saved_secrets).unwrap_or_default(),
            None => Vec::new(),
        };
        let secrets = match gather_secrets(self.secrets, draft.id.as_deref().unwrap_or(""), &saved, &draft.secrets) {
            Ok(s) => s,
            Err(e) => return Ok(failed(e)),
        };
        Ok(match driver.test(&connect_config(&draft.engine, &draft.rest, secrets)).await {
            Ok(info) => TestConnectionResult { ok: true, latency_ms: Some(info.latency_ms), server_version: Some(info.version), message: None, error: None },
            Err(e) => failed(e),
        })
    }
}

fn failed(e: AppError) -> TestConnectionResult {
    TestConnectionResult { ok: false, latency_ms: None, server_version: None, message: Some(e.message.clone()), error: Some(e) }
}
