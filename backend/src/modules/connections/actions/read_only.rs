//! «Solo lectura» se aplica al abrir la sesión (transacciones de solo lectura, archivo SQLite abierto para
//! leer…), así que cambiarlo con la conexión abierta exige reabrirla. Se reabre con la misma configuración
//! (y los mismos secretos) con los que se abrió: no hace falta volver a pedir la contraseña.

use serde_json::Value;

use crate::modules::connections::dtos::Connection;
use crate::modules::connections::sessions::SessionRegistry;
use crate::modules::shared::errors::AppError;
use crate::modules::shared::ports::{ConnectionRepository, DriverRegistry};
use crate::modules::shared::i18n::t;

/// Valor guardado del ajuste.
pub fn read_only_of(connection: &Connection) -> bool {
    connection.rest.get("readOnly").and_then(Value::as_bool).unwrap_or(false)
}

/// Si la conexión está abierta con otro valor de «Solo lectura», la reabre con el guardado. Devuelve si la reabrió.
pub struct ApplyReadOnly<'a> {
    pub drivers: &'a dyn DriverRegistry,
    pub sessions: &'a SessionRegistry,
}

impl ApplyReadOnly<'_> {
    pub async fn execute(&self, connection: &Connection) -> Result<bool, AppError> {
        let wanted = read_only_of(connection);
        let Some(mut config) = self.sessions.config(&connection.id).await else { return Ok(false) };
        if config.read_only == wanted {
            return Ok(false);
        }
        config.read_only = wanted;
        let driver = self.drivers.driver(&connection.engine).ok_or_else(|| AppError::no_driver(&connection.engine))?;
        let session = driver.open(config.clone()).await?;
        self.sessions.insert(&connection.id, session, config).await;
        Ok(true)
    }
}

/// Activa o desactiva «Solo lectura» de una conexión (desde la barra de estado): primero reabre la sesión si
/// está abierta y, solo si eso funciona, guarda el ajuste. Si falla, todo queda como estaba.
pub struct SetReadOnly<'a> {
    pub repo: &'a dyn ConnectionRepository,
    pub drivers: &'a dyn DriverRegistry,
    pub sessions: &'a SessionRegistry,
}

impl SetReadOnly<'_> {
    pub async fn execute(&self, id: &str, read_only: bool) -> Result<Connection, AppError> {
        let mut connection = self.repo.find(id)?.ok_or_else(|| AppError::new(t!("connections.theConnectionDoesntExist")).with_code("NOT_FOUND"))?;
        connection.rest.insert("readOnly".into(), Value::Bool(read_only));
        ApplyReadOnly { drivers: self.drivers, sessions: self.sessions }.execute(&connection).await?;
        self.repo.upsert(&connection)?;
        Ok(connection)
    }
}

#[cfg(test)]
mod tests {
    use std::collections::HashMap;
    use std::sync::Mutex;

    use serde_json::json;

    use super::*;
    use crate::infrastructure::drivers::Drivers;
    use crate::modules::connections::config::connect_config;
    use crate::modules::editing::dtos::AccessReason;

    struct Repo(Mutex<Vec<Connection>>);

    impl ConnectionRepository for Repo {
        fn list(&self) -> Result<Vec<Connection>, AppError> {
            Ok(self.0.lock().unwrap().clone())
        }
        fn find(&self, id: &str) -> Result<Option<Connection>, AppError> {
            Ok(self.0.lock().unwrap().iter().find(|c| c.id == id).cloned())
        }
        fn upsert(&self, c: &Connection) -> Result<(), AppError> {
            let mut all = self.0.lock().unwrap();
            all.retain(|x| x.id != c.id);
            all.push(c.clone());
            Ok(())
        }
        fn delete(&self, _: &str) -> Result<(), AppError> {
            Ok(())
        }
    }

    #[tokio::test]
    async fn cambia_solo_lectura_con_la_conexion_abierta() {
        let path = std::env::temp_dir().join(format!("nodidb-ro-{}.db", std::process::id()));
        let _ = std::fs::remove_file(&path);
        rusqlite::Connection::open(&path).unwrap().execute_batch("CREATE TABLE t (id INTEGER PRIMARY KEY)").unwrap();
        let Value::Object(rest) = json!({ "filePath": path.to_string_lossy(), "readOnly": true }) else { panic!() };
        let conn = Connection { id: "c1".into(), name: "local".into(), engine: "sqlite".into(), saved_secrets: vec![], created_at: String::new(), last_used_at: None, rest };
        let repo = Repo(Mutex::new(vec![conn.clone()]));
        let drivers = Drivers { known_hosts: std::env::temp_dir().join("nodidb-known-hosts") };
        let sessions = SessionRegistry::default();
        let set = SetReadOnly { repo: &repo, drivers: &drivers, sessions: &sessions };

        // Cerrada: solo se guarda el ajuste.
        assert!(read_only_of(&set.execute("c1", true).await.unwrap()));
        let config = connect_config("sqlite", &conn.rest, HashMap::new());
        let session = drivers.driver("sqlite").unwrap().open(config.clone()).await.unwrap();
        sessions.insert("c1", session, config).await;
        let access = sessions.get("c1").await.unwrap().connection_access("").await.unwrap();
        assert_eq!(access.reason, Some(AccessReason::ReadOnlySetting));

        // Abierta: se reabre con el ajuste nuevo y se guarda.
        let saved = set.execute("c1", false).await.unwrap();
        assert!(!read_only_of(&saved) && !read_only_of(&repo.find("c1").unwrap().unwrap()));
        assert!(sessions.get("c1").await.unwrap().connection_access("").await.unwrap().writable);
        assert!(!sessions.config("c1").await.unwrap().read_only);
        // Mismo valor: no se reabre.
        assert!(!ApplyReadOnly { drivers: &drivers, sessions: &sessions }.execute(&saved).await.unwrap());

        // Si no se puede reabrir (el archivo ya no está), no cambia nada.
        sessions.get("c1").await.unwrap().close().await;
        std::fs::remove_file(&path).unwrap();
        std::fs::create_dir(&path).unwrap();
        assert!(set.execute("c1", true).await.is_err());
        assert!(!read_only_of(&repo.find("c1").unwrap().unwrap()));
        std::fs::remove_dir(&path).unwrap();
    }
}
