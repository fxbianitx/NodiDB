use crate::modules::connections::dtos::Connection;
use crate::modules::shared::errors::AppError;

/// Conexiones guardadas (sin secretos). Hoy: SQLite local.
pub trait ConnectionRepository: Send + Sync {
    fn list(&self) -> Result<Vec<Connection>, AppError>;
    fn find(&self, id: &str) -> Result<Option<Connection>, AppError>;
    /// Crea o actualiza (conserva el orden de creación).
    fn upsert(&self, connection: &Connection) -> Result<(), AppError>;
    fn delete(&self, id: &str) -> Result<(), AppError>;
}
