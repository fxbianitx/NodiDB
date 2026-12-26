//! Lo que las herramientas de agentes necesitan de fuera (la app de Tauri lo implementa).

use std::sync::Arc;

use async_trait::async_trait;

use super::dtos::OpenRequest;
use crate::modules::shared::errors::AppError;
use crate::modules::shared::ports::DbSession;

/// Sesión abierta de una conexión guardada (la abre con el llavero si hace falta).
#[async_trait]
pub trait SessionSource: Send + Sync {
    async fn session(&self, connection_id: &str) -> Result<Arc<dyn DbSession>, AppError>;
}

/// Interfaz de NodiDB: recibe las peticiones de abrir tablas o consultas.
pub trait AgentUi: Send + Sync {
    fn open(&self, request: OpenRequest) -> Result<(), AppError>;
}
