use crate::modules::saved_queries::dtos::SavedQuery;
use crate::modules::shared::errors::AppError;

/// Consultas guardadas. Hoy: SQLite local.
pub trait SavedQueryRepository: Send + Sync {
    /// En orden de creación.
    fn list(&self) -> Result<Vec<SavedQuery>, AppError>;
    fn find(&self, id: &str) -> Result<Option<SavedQuery>, AppError>;
    fn upsert(&self, query: &SavedQuery) -> Result<(), AppError>;
    /// Inserta si no existe ese id; devuelve si se insertó.
    fn insert_if_missing(&self, query: &SavedQuery) -> Result<bool, AppError>;
    fn delete(&self, id: &str) -> Result<(), AppError>;
}
