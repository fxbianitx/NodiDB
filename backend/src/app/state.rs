//! Estado compartido por todos los comandos (y todas las ventanas).

use std::path::PathBuf;
use std::sync::Arc;

use crate::infrastructure::credentials::KeyringStore;
use crate::infrastructure::drivers::Drivers;
use crate::infrastructure::storage::{LocalDatabase, SqliteConnectionRepository, SqliteDiagramRepository, SqliteHistoryRepository, SqliteSavedQueryRepository};
use crate::modules::connections::actions::ensure_session::EnsureSession;
use crate::modules::connections::sessions::SessionRegistry;
use crate::modules::query::runs::RunRegistry;
use crate::modules::shared::errors::AppError;
use crate::modules::shared::ports::{
    ConnectionRepository, CredentialStore, DbSession, DiagramRepository, DriverRegistry, HistoryRepository,
    SavedQueryRepository,
};

pub struct AppState {
    pub connections: Arc<dyn ConnectionRepository>,
    pub history: Arc<dyn HistoryRepository>,
    pub saved_queries: Arc<dyn SavedQueryRepository>,
    pub diagrams: Arc<dyn DiagramRepository>,
    pub secrets: Arc<dyn CredentialStore>,
    pub drivers: Arc<dyn DriverRegistry>,
    /// Conexiones abiertas.
    pub sessions: SessionRegistry,
    /// Consultas en curso (para cancelarlas).
    pub runs: RunRegistry,
    /// Lecturas del visor de tabla en curso. Aparte: no son motivo para retrasar una actualización.
    pub reads: RunRegistry,
}

impl AppState {
    /// `known_hosts`: archivo donde se apuntan las huellas de los servidores SSH aceptados.
    pub fn new(db: LocalDatabase, known_hosts: PathBuf) -> Self {
        Self {
            connections: Arc::new(SqliteConnectionRepository::new(db.clone())),
            history: Arc::new(SqliteHistoryRepository::new(db.clone())),
            saved_queries: Arc::new(SqliteSavedQueryRepository::new(db.clone())),
            diagrams: Arc::new(SqliteDiagramRepository::new(db)),
            secrets: Arc::new(KeyringStore),
            drivers: Arc::new(Drivers { known_hosts }),
            sessions: SessionRegistry::default(),
            runs: RunRegistry::default(),
            reads: RunRegistry::default(),
        }
    }

    /// Sesión abierta de la conexión (la reabre si hace falta).
    pub async fn session(&self, connection_id: &str) -> Result<Arc<dyn DbSession>, AppError> {
        EnsureSession {
            repo: self.connections.as_ref(),
            secrets: self.secrets.as_ref(),
            drivers: self.drivers.as_ref(),
            sessions: &self.sessions,
        }
        .execute(connection_id)
        .await
    }
}
