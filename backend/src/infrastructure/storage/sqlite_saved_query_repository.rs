use rusqlite::{params, OptionalExtension};

use super::LocalDatabase;
use crate::modules::saved_queries::dtos::SavedQuery;
use crate::modules::shared::errors::AppError;
use crate::modules::shared::ports::SavedQueryRepository;

pub struct SqliteSavedQueryRepository {
    db: LocalDatabase,
}

impl SqliteSavedQueryRepository {
    pub fn new(db: LocalDatabase) -> Self {
        Self { db }
    }
}

impl SavedQueryRepository for SqliteSavedQueryRepository {
    fn list(&self) -> Result<Vec<SavedQuery>, AppError> {
        let conn = self.db.lock();
        let mut stmt = conn.prepare("SELECT data FROM saved_queries ORDER BY created_at, rowid")?;
        let rows = stmt.query_map([], |r| r.get::<_, String>(0))?;
        rows.map(|data| Ok(serde_json::from_str(&data?)?)).collect()
    }

    fn find(&self, id: &str) -> Result<Option<SavedQuery>, AppError> {
        let data: Option<String> =
            self.db.lock().query_row("SELECT data FROM saved_queries WHERE id = ?1", [id], |r| r.get(0)).optional()?;
        Ok(data.map(|d| serde_json::from_str(&d)).transpose()?)
    }

    fn upsert(&self, q: &SavedQuery) -> Result<(), AppError> {
        let data = serde_json::to_string(q)?;
        self.db.lock().execute(
            "INSERT INTO saved_queries (id, name, folder, data, created_at, updated_at)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6)
             ON CONFLICT(id) DO UPDATE SET name = ?2, folder = ?3, data = ?4, updated_at = ?6",
            params![q.id, q.name, q.folder, data, q.created_at, q.updated_at],
        )?;
        Ok(())
    }

    fn insert_if_missing(&self, q: &SavedQuery) -> Result<bool, AppError> {
        let data = serde_json::to_string(q)?;
        let n = self.db.lock().execute(
            "INSERT OR IGNORE INTO saved_queries (id, name, folder, data, created_at, updated_at)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6)",
            params![q.id, q.name, q.folder, data, q.created_at, q.updated_at],
        )?;
        Ok(n > 0)
    }

    fn delete(&self, id: &str) -> Result<(), AppError> {
        self.db.lock().execute("DELETE FROM saved_queries WHERE id = ?1", [id])?;
        Ok(())
    }
}
