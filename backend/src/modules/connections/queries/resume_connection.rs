use crate::modules::connections::dtos::Connection;
use crate::modules::connections::sessions::SessionRegistry;
use crate::modules::shared::errors::AppError;
use crate::modules::shared::ports::ConnectionRepository;

/// Retoma una conexión que sigue abierta en el backend (p. ej. tras recargar la ventana): devuelve la conexión sin
/// volver a abrir la sesión ni pedir secretos. `None` si no hay sesión abierta: el frontend conecta como siempre.
pub struct ResumeConnection<'a> {
    pub repo: &'a dyn ConnectionRepository,
    pub sessions: &'a SessionRegistry,
}

impl ResumeConnection<'_> {
    pub async fn execute(&self, id: &str) -> Result<Option<Connection>, AppError> {
        if self.sessions.get(id).await.is_none() {
            return Ok(None);
        }
        self.repo.find(id)
    }
}
