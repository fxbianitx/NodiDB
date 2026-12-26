use serde_json::Value;

use crate::modules::diagrams::dtos::{ErLayout, SavedDiagram};
use crate::modules::shared::errors::AppError;

/// Diagramas ER guardados y posiciones por esquema. Hoy: SQLite local.
pub trait DiagramRepository: Send + Sync {
    /// Los editados más recientemente primero.
    fn list(&self) -> Result<Vec<SavedDiagram>, AppError>;
    fn find(&self, id: &str) -> Result<Option<SavedDiagram>, AppError>;
    fn upsert(&self, diagram: &SavedDiagram) -> Result<(), AppError>;
    /// Inserta si no existe ese id; devuelve si se insertó.
    fn insert_if_missing(&self, diagram: &SavedDiagram) -> Result<bool, AppError>;
    fn delete(&self, id: &str) -> Result<(), AppError>;

    fn layout(&self, connection_id: &str, database: &str, schema: &str) -> Result<Option<Value>, AppError>;
    fn set_layout(&self, layout: &ErLayout) -> Result<(), AppError>;
    fn delete_layout(&self, connection_id: &str, database: &str, schema: &str) -> Result<(), AppError>;
}
