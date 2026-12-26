//! Base de datos local de la app (SQLite): conexiones guardadas, historial, consultas guardadas y diagramas ER. Vive en la carpeta de datos de la app (`~/Library/Application Support/dev.nodidb.app`).

use std::path::Path;
use std::sync::{Arc, Mutex, MutexGuard};

use rusqlite::{Connection as Sqlite, ErrorCode, OpenFlags};

use crate::modules::shared::errors::AppError;
use crate::modules::shared::i18n::t;

/// Cada migración se aplica una vez, en orden; `PRAGMA user_version` guarda cuántas van.
const MIGRATIONS: &[&str] = &[
    // 1: conexiones. `data` es el JSON de la conexión sin secretos.
    "CREATE TABLE connections (
        id         TEXT PRIMARY KEY,
        name       TEXT NOT NULL,
        engine     TEXT NOT NULL,
        data       TEXT NOT NULL,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
    );",
    // 2: historial de ejecuciones y consultas guardadas. `data` es el JSON completo de cada una; las
    // columnas aparte sirven para ordenar y recortar.
    "CREATE TABLE history (
        id            TEXT PRIMARY KEY,
        executed_at   TEXT NOT NULL,
        connection_id TEXT NOT NULL,
        data          TEXT NOT NULL
    );
    CREATE INDEX history_executed_at ON history (executed_at DESC);
    CREATE TABLE saved_queries (
        id         TEXT PRIMARY KEY,
        name       TEXT NOT NULL,
        folder     TEXT NOT NULL,
        data       TEXT NOT NULL,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
    );",
    // 3: diagramas ER guardados y posiciones manuales del diagrama de cada esquema.
    "CREATE TABLE saved_diagrams (
        id            TEXT PRIMARY KEY,
        name          TEXT NOT NULL,
        connection_id TEXT NOT NULL,
        data          TEXT NOT NULL,
        created_at    TEXT NOT NULL,
        updated_at    TEXT NOT NULL
    );
    CREATE TABLE er_layouts (
        connection_id TEXT NOT NULL,
        database      TEXT NOT NULL,
        schema        TEXT NOT NULL,
        positions     TEXT NOT NULL,
        updated_at    TEXT NOT NULL,
        PRIMARY KEY (connection_id, database, schema)
    );",
    // 4: el tiempo máximo de la conexión pasa a mandar sobre el de Ajustes. Hasta ahora el editor no le hacía caso
    // y el formulario ponía 60 en todas: ese 60 no lo eligió nadie, así que pasa a 0 (usar el de Ajustes).
    // Y se quita el certificado de cliente en los motores que no lo admiten: el formulario ya no lo muestra.
    "UPDATE connections SET data = json_set(data, '$.queryTimeoutSec', 0) WHERE json_extract(data, '$.queryTimeoutSec') = 60;
    UPDATE connections SET data = json_set(data, '$.ssl.certPath', '', '$.ssl.keyPath', '')
        WHERE engine IN ('mysql', 'mariadb', 'tidb', 'clickhouse') AND json_type(data, '$.ssl') = 'object';",
];

#[derive(Clone)]
pub struct LocalDatabase {
    conn: Arc<Mutex<Sqlite>>,
}

impl LocalDatabase {
    pub fn open(path: &Path) -> Result<Self, AppError> {
        if let Some(dir) = path.parent() {
            std::fs::create_dir_all(dir).map_err(|e| AppError::new(t!("app.couldntCreateTheDataFolder", e = e)))?;
        }
        let conn = Sqlite::open(path)?;
        conn.execute_batch("PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;")?;
        migrate(&conn)?;
        Ok(Self { conn: Arc::new(Mutex::new(conn)) })
    }

    /// ¿El archivo existe pero no es una base SQLite legible? (No es lo mismo que no poder abrirlo por permisos.)
    pub fn is_damaged(path: &Path) -> bool {
        let read = Sqlite::open_with_flags(path, OpenFlags::SQLITE_OPEN_READ_ONLY)
            .and_then(|c| c.query_row("SELECT count(*) FROM sqlite_master", [], |r| r.get::<_, i64>(0)));
        matches!(read, Err(e) if matches!(e.sqlite_error_code(), Some(ErrorCode::NotADatabase | ErrorCode::DatabaseCorrupt)))
    }

    #[cfg(test)]
    pub fn in_memory() -> Self {
        let conn = Sqlite::open_in_memory().expect("sqlite en memoria");
        migrate(&conn).expect("migraciones");
        Self { conn: Arc::new(Mutex::new(conn)) }
    }

    pub fn lock(&self) -> MutexGuard<'_, Sqlite> {
        // Si otro hilo falló con el candado tomado, los datos siguen siendo válidos (cada escritura es atómica).
        self.conn.lock().unwrap_or_else(|e| e.into_inner())
    }
}

fn migrate(conn: &Sqlite) -> Result<(), AppError> {
    let version: u32 = conn.query_row("PRAGMA user_version", [], |r| r.get(0))?;
    for (i, sql) in MIGRATIONS.iter().enumerate().skip(version as usize) {
        conn.execute_batch(&format!("BEGIN; {sql} PRAGMA user_version = {}; COMMIT;", i + 1))?;
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::{json, Value};

    #[test]
    fn la_migracion_4_respeta_lo_que_eligio_el_usuario() {
        let conn = Sqlite::open_in_memory().unwrap();
        for sql in &MIGRATIONS[..3] {
            conn.execute_batch(sql).unwrap();
        }
        conn.execute_batch("PRAGMA user_version = 3").unwrap();
        let ssl = json!({ "mode": "required", "certPath": "c", "keyPath": "k" });
        for (id, engine, secs) in [("a", "postgres", 60), ("b", "mysql", 5)] {
            let data = json!({ "id": id, "queryTimeoutSec": secs, "ssl": ssl }).to_string();
            conn.execute("INSERT INTO connections VALUES (?1, ?1, ?2, ?3, '', '')", [id, engine, &data]).unwrap();
        }
        migrate(&conn).unwrap();
        let read = |id: &str| -> Value {
            let data: String = conn.query_row("SELECT data FROM connections WHERE id = ?1", [id], |r| r.get(0)).unwrap();
            serde_json::from_str(&data).unwrap()
        };
        assert_eq!(read("a"), json!({ "id": "a", "queryTimeoutSec": 0, "ssl": ssl }));
        assert_eq!(read("b"), json!({ "id": "b", "queryTimeoutSec": 5, "ssl": { "mode": "required", "certPath": "", "keyPath": "" } }));
    }
}
