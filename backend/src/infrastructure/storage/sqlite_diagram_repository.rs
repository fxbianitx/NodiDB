use rusqlite::{params, OptionalExtension};
use serde_json::Value;

use super::LocalDatabase;
use crate::modules::connections::dtos::now_iso;
use crate::modules::diagrams::dtos::{ErLayout, SavedDiagram};
use crate::modules::shared::errors::AppError;
use crate::modules::shared::ports::DiagramRepository;

pub struct SqliteDiagramRepository {
    db: LocalDatabase,
}

impl SqliteDiagramRepository {
    pub fn new(db: LocalDatabase) -> Self {
        Self { db }
    }

    fn write(&self, d: &SavedDiagram, sql: &str) -> Result<usize, AppError> {
        let data = serde_json::to_string(d)?;
        Ok(self.db.lock().execute(sql, params![d.id, d.name, d.connection_id, data, d.created_at, d.updated_at])?)
    }
}

impl DiagramRepository for SqliteDiagramRepository {
    fn list(&self) -> Result<Vec<SavedDiagram>, AppError> {
        let conn = self.db.lock();
        let mut stmt = conn.prepare("SELECT data FROM saved_diagrams ORDER BY updated_at DESC, rowid DESC")?;
        let rows = stmt.query_map([], |r| r.get::<_, String>(0))?;
        rows.map(|data| Ok(serde_json::from_str(&data?)?)).collect()
    }

    fn find(&self, id: &str) -> Result<Option<SavedDiagram>, AppError> {
        let data: Option<String> =
            self.db.lock().query_row("SELECT data FROM saved_diagrams WHERE id = ?1", [id], |r| r.get(0)).optional()?;
        Ok(data.map(|d| serde_json::from_str(&d)).transpose()?)
    }

    fn upsert(&self, d: &SavedDiagram) -> Result<(), AppError> {
        self.write(
            d,
            "INSERT INTO saved_diagrams (id, name, connection_id, data, created_at, updated_at)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6)
             ON CONFLICT(id) DO UPDATE SET name = ?2, connection_id = ?3, data = ?4, updated_at = ?6",
        )
        .map(|_| ())
    }

    fn insert_if_missing(&self, d: &SavedDiagram) -> Result<bool, AppError> {
        Ok(self.write(
            d,
            "INSERT OR IGNORE INTO saved_diagrams (id, name, connection_id, data, created_at, updated_at)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6)",
        )? > 0)
    }

    fn delete(&self, id: &str) -> Result<(), AppError> {
        self.db.lock().execute("DELETE FROM saved_diagrams WHERE id = ?1", [id])?;
        Ok(())
    }

    fn layout(&self, connection_id: &str, database: &str, schema: &str) -> Result<Option<Value>, AppError> {
        let data: Option<String> = self
            .db
            .lock()
            .query_row(
                "SELECT positions FROM er_layouts WHERE connection_id = ?1 AND database = ?2 AND schema = ?3",
                params![connection_id, database, schema],
                |r| r.get(0),
            )
            .optional()?;
        Ok(data.map(|d| serde_json::from_str(&d)).transpose()?)
    }

    fn set_layout(&self, l: &ErLayout) -> Result<(), AppError> {
        let positions = serde_json::to_string(&l.positions)?;
        self.db.lock().execute(
            "INSERT INTO er_layouts (connection_id, database, schema, positions, updated_at) VALUES (?1, ?2, ?3, ?4, ?5)
             ON CONFLICT(connection_id, database, schema) DO UPDATE SET positions = ?4, updated_at = ?5",
            params![l.connection_id, l.database, l.schema, positions, now_iso()],
        )?;
        Ok(())
    }

    fn delete_layout(&self, connection_id: &str, database: &str, schema: &str) -> Result<(), AppError> {
        self.db.lock().execute(
            "DELETE FROM er_layouts WHERE connection_id = ?1 AND database = ?2 AND schema = ?3",
            params![connection_id, database, schema],
        )?;
        Ok(())
    }
}
