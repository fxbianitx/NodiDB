use crate::modules::connections::dtos::{now_iso, Connection, ConnectionDraft};
use crate::modules::shared::errors::AppError;
use crate::modules::shared::ports::{ConnectionRepository, CredentialStore};
use crate::modules::shared::i18n::t;

/// Crea o edita una conexión. Los secretos escritos van al llavero (si `saveSecrets`);
/// en la base de datos local solo queda la lista de nombres (`savedSecrets`).
pub struct SaveConnection<'a> {
    pub repo: &'a dyn ConnectionRepository,
    pub secrets: &'a dyn CredentialStore,
}

impl SaveConnection<'_> {
    pub fn execute(&self, draft: ConnectionDraft) -> Result<Connection, AppError> {
        let name = draft.name.trim().to_string();
        if name.is_empty() {
            return Err(AppError::new(t!("connections.theConnectionNeedsAName")).with_code("VALIDATION"));
        }
        let prev = match &draft.id {
            Some(id) => Some(self.repo.find(id)?.ok_or_else(|| AppError::new(t!("connections.theConnectionNoLongerExists")).with_code("NOT_FOUND"))?),
            None => None,
        };
        let id = prev.as_ref().map(|p| p.id.clone()).unwrap_or_else(|| format!("conn-{}", uuid::Uuid::new_v4()));
        let previous_saved = prev.as_ref().map(|p| p.saved_secrets.clone()).unwrap_or(draft.saved_secrets.clone());

        let saved_secrets = if draft.save_secrets {
            let mut saved = previous_saved;
            for (secret, value) in draft.secrets.iter().filter(|(_, v)| !v.is_empty()) {
                self.secrets.set(&id, secret, value)?;
                if !saved.contains(secret) {
                    saved.push(secret.clone());
                }
            }
            saved
        } else {
            // El usuario ya no quiere guardarlos: se borran del llavero.
            for secret in &previous_saved {
                self.secrets.delete(&id, secret)?;
            }
            Vec::new()
        };

        let connection = Connection {
            id,
            name,
            engine: draft.engine,
            saved_secrets,
            created_at: prev.as_ref().map(|p| p.created_at.clone()).unwrap_or_else(now_iso),
            last_used_at: prev.and_then(|p| p.last_used_at),
            rest: draft.rest,
        };
        self.repo.upsert(&connection)?;
        Ok(connection)
    }
}
