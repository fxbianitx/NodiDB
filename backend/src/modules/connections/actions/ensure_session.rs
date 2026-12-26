use std::collections::HashMap;
use std::sync::Arc;

use super::secrets::gather_secrets;
use crate::modules::connections::config::connect_config;
use crate::modules::connections::sessions::SessionRegistry;
use crate::modules::shared::errors::AppError;
use crate::modules::shared::ports::{ConnectionRepository, CredentialStore, DbSession, DriverRegistry};
use crate::modules::shared::i18n::t;

/// Sesión abierta de una conexión. Si no la hay (p. ej. el backend se reinició), la reabre con los secretos
/// del llavero. Motor sin driver → error `NO_DRIVER` (el frontend usa datos de ejemplo).
pub struct EnsureSession<'a> {
    pub repo: &'a dyn ConnectionRepository,
    pub secrets: &'a dyn CredentialStore,
    pub drivers: &'a dyn DriverRegistry,
    pub sessions: &'a SessionRegistry,
}

impl EnsureSession<'_> {
    pub async fn execute(&self, id: &str) -> Result<Arc<dyn DbSession>, AppError> {
        if let Some(session) = self.sessions.get(id).await {
            return Ok(session);
        }
        let connection = self.repo.find(id)?.ok_or_else(|| AppError::new(t!("connections.theConnectionDoesntExist")).with_code("NOT_FOUND"))?;
        let driver = self.drivers.driver(&connection.engine).ok_or_else(|| AppError::no_driver(&connection.engine))?;
        let secrets = gather_secrets(self.secrets, id, &connection.saved_secrets, &HashMap::new())?;
        let config = connect_config(&connection.engine, &connection.rest, secrets);
        let session = driver.open(config.clone()).await?;
        self.sessions.insert(id, session.clone(), config).await;
        Ok(session)
    }
}
