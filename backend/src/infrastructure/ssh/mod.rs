//! Túnel SSH: conecta con el servidor intermedio (bastión), abre un puerto local en 127.0.0.1 y reenvía cada
//! conexión que llegue ahí hasta el servidor de base de datos. Los drivers no saben nada del túnel: solo reciben
//! la dirección local en `ConnectConfig.dial` (ver `drivers/tunneled.rs`).

mod auth;
mod host_keys;
mod tunnel;

pub use tunnel::{SshTunnel, Target};

use crate::modules::shared::errors::AppError;
use crate::modules::shared::i18n::Text;

/// Código de los errores del túnel (el frontend los muestra con su mensaje tal cual).
pub const SSH_ERROR: &str = "SSH";

fn ssh_error(message: impl Into<Text>) -> AppError {
    AppError::new(message).with_code(SSH_ERROR)
}

#[cfg(test)]
mod tests;
