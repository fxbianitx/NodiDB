//! Historial de ejecuciones del editor SQL (todas las conexiones), en la base local.

pub mod dtos;

use crate::modules::shared::errors::AppError;
use crate::modules::shared::ports::HistoryRepository;
use dtos::HistoryEntry;

/// Entradas que se conservan si el frontend no dice otra cosa (ajustes → historial).
pub const DEFAULT_MAX_ENTRIES: usize = 500;

pub struct History<'a> {
    pub repo: &'a dyn HistoryRepository,
}

impl History<'_> {
    pub fn list(&self) -> Result<Vec<HistoryEntry>, AppError> {
        self.repo.list()
    }

    /// Añade y recorta a las `max` más recientes.
    pub fn add(&self, entry: &HistoryEntry, max: Option<usize>) -> Result<(), AppError> {
        self.repo.add(entry)?;
        self.repo.keep_latest(max.unwrap_or(DEFAULT_MAX_ENTRIES).max(1))
    }

    pub fn delete(&self, id: &str) -> Result<(), AppError> {
        self.repo.delete(id)
    }

    pub fn clear(&self) -> Result<(), AppError> {
        self.repo.clear()
    }

    /// Trae el historial que la app guardaba antes en la ventana (localStorage). Las que ya existen se ignoran.
    pub fn import(&self, entries: &[HistoryEntry]) -> Result<usize, AppError> {
        entries.iter().try_fold(0, |n, e| Ok(n + usize::from(self.repo.insert_if_missing(e)?)))
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::infrastructure::storage::{LocalDatabase, SqliteHistoryRepository};

    fn entry(id: &str, at: &str) -> HistoryEntry {
        serde_json::from_value(serde_json::json!({
            "id": id, "sql": "select 1", "connectionId": "c1", "connectionName": "Local", "connectionColor": "blue",
            "database": "tienda", "executedAt": at, "durationMs": 3.5, "status": "success", "rowCount": 1
        }))
        .unwrap()
    }

    #[test]
    fn guarda_ordena_recorta_e_importa() {
        let repo = SqliteHistoryRepository::new(LocalDatabase::in_memory());
        let h = History { repo: &repo };
        h.add(&entry("a", "2026-01-01T10:00:00.000Z"), Some(2)).unwrap();
        h.add(&entry("b", "2026-01-01T11:00:00.000Z"), Some(2)).unwrap();
        h.add(&entry("c", "2026-01-01T12:00:00.000Z"), Some(2)).unwrap();
        let ids: Vec<String> = h.list().unwrap().into_iter().map(|e| e.id).collect();
        assert_eq!(ids, ["c", "b"]);

        // Importar no duplica ni pisa lo que ya hay.
        assert_eq!(h.import(&[entry("b", "2020-01-01T00:00:00.000Z"), entry("z", "2025-01-01T00:00:00.000Z")]).unwrap(), 1);
        let list = h.list().unwrap();
        assert_eq!(list.len(), 3);
        assert_eq!(list[1].executed_at, "2026-01-01T11:00:00.000Z");
        // Los campos opcionales viajan intactos.
        assert_eq!(serde_json::to_value(&list[0]).unwrap()["rowCount"], 1);

        h.delete("c").unwrap();
        assert_eq!(h.list().unwrap().len(), 2);
        h.clear().unwrap();
        assert!(h.list().unwrap().is_empty());
    }
}
