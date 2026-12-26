use crate::modules::history::dtos::HistoryEntry;
use crate::modules::shared::errors::AppError;

/// Historial de ejecuciones. Hoy: SQLite local.
pub trait HistoryRepository: Send + Sync {
    /// Más recientes primero.
    fn list(&self) -> Result<Vec<HistoryEntry>, AppError>;
    fn add(&self, entry: &HistoryEntry) -> Result<(), AppError>;
    /// Inserta si no existe ese id; devuelve si se insertó.
    fn insert_if_missing(&self, entry: &HistoryEntry) -> Result<bool, AppError>;
    /// Borra todo menos las `max` más recientes.
    fn keep_latest(&self, max: usize) -> Result<(), AppError>;
    fn delete(&self, id: &str) -> Result<(), AppError>;
    fn clear(&self) -> Result<(), AppError>;
}
