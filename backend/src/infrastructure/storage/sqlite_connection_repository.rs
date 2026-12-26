use rusqlite::{params, OptionalExtension};

use super::LocalDatabase;
use crate::modules::connections::dtos::{now_iso, Connection};
use crate::modules::shared::errors::AppError;
use crate::modules::shared::ports::ConnectionRepository;

pub struct SqliteConnectionRepository {
    db: LocalDatabase,
}

impl SqliteConnectionRepository {
    pub fn new(db: LocalDatabase) -> Self {
        Self { db }
    }
}

impl ConnectionRepository for SqliteConnectionRepository {
    fn list(&self) -> Result<Vec<Connection>, AppError> {
        let conn = self.db.lock();
        let mut stmt = conn.prepare("SELECT data FROM connections ORDER BY rowid")?;
        let rows = stmt.query_map([], |r| r.get::<_, String>(0))?;
        rows.map(|data| Ok(serde_json::from_str(&data?)?)).collect()
    }

    fn find(&self, id: &str) -> Result<Option<Connection>, AppError> {
        let data: Option<String> = self
            .db
            .lock()
            .query_row("SELECT data FROM connections WHERE id = ?1", [id], |r| r.get(0))
            .optional()?;
        Ok(data.map(|d| serde_json::from_str(&d)).transpose()?)
    }

    fn upsert(&self, c: &Connection) -> Result<(), AppError> {
        let data = serde_json::to_string(c)?;
        self.db.lock().execute(
            "INSERT INTO connections (id, name, engine, data, created_at, updated_at)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6)
             ON CONFLICT(id) DO UPDATE SET name = ?2, engine = ?3, data = ?4, updated_at = ?6",
            params![c.id, c.name, c.engine, data, c.created_at, now_iso()],
        )?;
        Ok(())
    }

    fn delete(&self, id: &str) -> Result<(), AppError> {
        self.db.lock().execute("DELETE FROM connections WHERE id = ?1", [id])?;
        Ok(())
    }
}
