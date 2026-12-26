use std::collections::HashMap;

use super::secrets::gather_secrets;
use crate::modules::connections::config::connect_config;
use crate::modules::connections::dtos::{now_iso, Connection};
use crate::modules::connections::sessions::SessionRegistry;
use crate::modules::shared::errors::AppError;
use crate::modules::shared::ports::{ConnectionRepository, CredentialStore, DriverRegistry};
use crate::modules::shared::i18n::t;

/// Conecta: reúne los secretos (llavero + los escritos al conectar), abre la sesión con el driver del motor y,
/// si funcionó, guarda en el llavero los que se pidió recordar y marca la fecha de uso.
/// Un motor sin driver todavía no abre nada (el frontend usa datos de ejemplo).
pub struct Connect<'a> {
    pub repo: &'a dyn ConnectionRepository,
    pub secrets: &'a dyn CredentialStore,
    pub drivers: &'a dyn DriverRegistry,
    pub sessions: &'a SessionRegistry,
}

impl Connect<'_> {
    pub async fn execute(&self, id: &str, provided: HashMap<String, String>, remember: bool) -> Result<Connection, AppError> {
        let mut connection = self.repo.find(id)?.ok_or_else(|| AppError::new(t!("connections.theConnectionDoesntExist")).with_code("NOT_FOUND"))?;
        let secrets = gather_secrets(self.secrets, id, &connection.saved_secrets, &provided)?;

        if let Some(driver) = self.drivers.driver(&connection.engine) {
            let config = connect_config(&connection.engine, &connection.rest, secrets);
            let session = driver.open(config.clone()).await?;
            self.sessions.insert(id, session, config).await;
        }

        if remember {
            for (name, value) in provided.iter().filter(|(_, v)| !v.is_empty()) {
                self.secrets.set(id, name, value)?;
                if !connection.saved_secrets.contains(name) {
                    connection.saved_secrets.push(name.clone());
                }
            }
        }
        connection.last_used_at = Some(now_iso());
        // Solo ordena «Recientes»: con el disco lleno no se puede apuntar, y aun así hay que poder conectar.
        let _ = self.repo.upsert(&connection);
        Ok(connection)
    }
}
