use crate::modules::shared::errors::AppError;
use crate::modules::shared::ports::{ConnectionRepository, CredentialStore};

/// Borra la conexión y sus secretos del llavero.
pub struct DeleteConnection<'a> {
    pub repo: &'a dyn ConnectionRepository,
    pub secrets: &'a dyn CredentialStore,
}

impl DeleteConnection<'_> {
    pub fn execute(&self, id: &str) -> Result<(), AppError> {
        if let Some(connection) = self.repo.find(id)? {
            for secret in &connection.saved_secrets {
                self.secrets.delete(id, secret)?;
            }
        }
        self.repo.delete(id)
    }
}
