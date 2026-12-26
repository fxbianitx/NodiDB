use rusqlite::params;

use super::LocalDatabase;
use crate::modules::history::dtos::HistoryEntry;
use crate::modules::shared::errors::AppError;
use crate::modules::shared::ports::HistoryRepository;

pub struct SqliteHistoryRepository {
    db: LocalDatabase,
}

impl SqliteHistoryRepository {
    pub fn new(db: LocalDatabase) -> Self {
        Self { db }
    }

    fn insert(&self, e: &HistoryEntry, verb: &str) -> Result<usize, AppError> {
        let data = serde_json::to_string(e)?;
        Ok(self.db.lock().execute(
            &format!("{verb} INTO history (id, executed_at, connection_id, data) VALUES (?1, ?2, ?3, ?4)"),
            params![e.id, e.executed_at, e.connection_id, data],
        )?)
    }
}

impl HistoryRepository for SqliteHistoryRepository {
    fn list(&self) -> Result<Vec<HistoryEntry>, AppError> {
        let conn = self.db.lock();
        // A igual hora, la última insertada primero.
        let mut stmt = conn.prepare("SELECT data FROM history ORDER BY executed_at DESC, rowid DESC")?;
        let rows = stmt.query_map([], |r| r.get::<_, String>(0))?;
        rows.map(|data| Ok(serde_json::from_str(&data?)?)).collect()
    }

    fn add(&self, e: &HistoryEntry) -> Result<(), AppError> {
        self.insert(e, "INSERT OR REPLACE").map(|_| ())
    }

    fn insert_if_missing(&self, e: &HistoryEntry) -> Result<bool, AppError> {
        Ok(self.insert(e, "INSERT OR IGNORE")? > 0)
    }

    fn keep_latest(&self, max: usize) -> Result<(), AppError> {
        self.db.lock().execute(
            "DELETE FROM history WHERE id NOT IN (SELECT id FROM history ORDER BY executed_at DESC, rowid DESC LIMIT ?1)",
            [max as i64],
        )?;
        Ok(())
    }

    fn delete(&self, id: &str) -> Result<(), AppError> {
        self.db.lock().execute("DELETE FROM history WHERE id = ?1", [id])?;
        Ok(())
    }

    fn clear(&self) -> Result<(), AppError> {
        self.db.lock().execute("DELETE FROM history", [])?;
        Ok(())
    }
}
