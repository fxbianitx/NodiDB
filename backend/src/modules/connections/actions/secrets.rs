use std::collections::HashMap;

use crate::modules::shared::errors::AppError;
use crate::modules::shared::ports::CredentialStore;
use crate::modules::shared::i18n::t;

/// Secretos para abrir la conexión: los del llavero (`saved`) más los escritos ahora (`provided`, mandan).
/// Falla si un secreto guardado ya no está en el llavero y no se ha escrito.
pub fn gather_secrets(
    store: &dyn CredentialStore,
    connection_id: &str,
    saved: &[String],
    provided: &HashMap<String, String>,
) -> Result<HashMap<String, String>, AppError> {
    let mut secrets = HashMap::new();
    for name in saved.iter().filter(|n| !provided.contains_key(*n)) {
        match store.get(connection_id, name)? {
            Some(value) => {
                secrets.insert(name.clone(), value);
            }
            None => {
                return Err(AppError::new(t!("connections.theSecretIsNoLongerIn", name = name)).with_code("SECRET_MISSING"))
            }
        }
    }
    secrets.extend(provided.iter().filter(|(_, v)| !v.is_empty()).map(|(k, v)| (k.clone(), v.clone())));
    Ok(secrets)
}
