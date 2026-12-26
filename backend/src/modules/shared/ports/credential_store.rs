use crate::modules::shared::errors::AppError;

/// Secretos de una conexión (contraseñas, tokens…). Hoy: llavero del sistema.
/// `name` es el nombre del secreto en el formulario: `password`, `ssh.password`, `token`…
pub trait CredentialStore: Send + Sync {
    fn set(&self, connection_id: &str, name: &str, value: &str) -> Result<(), AppError>;
    fn get(&self, connection_id: &str, name: &str) -> Result<Option<String>, AppError>;
    /// No falla si el secreto no existe.
    fn delete(&self, connection_id: &str, name: &str) -> Result<(), AppError>;
}
