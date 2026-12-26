//! Llavero en memoria para los tests (no toca el del sistema).

use std::collections::HashMap;
use std::sync::Mutex;

use crate::modules::shared::errors::AppError;
use crate::modules::shared::ports::CredentialStore;

#[derive(Default)]
pub struct MemoryStore(pub Mutex<HashMap<String, String>>);

impl CredentialStore for MemoryStore {
    fn set(&self, id: &str, name: &str, value: &str) -> Result<(), AppError> {
        self.0.lock().unwrap().insert(format!("{id}/{name}"), value.to_string());
        Ok(())
    }
    fn get(&self, id: &str, name: &str) -> Result<Option<String>, AppError> {
        Ok(self.0.lock().unwrap().get(&format!("{id}/{name}")).cloned())
    }
    fn delete(&self, id: &str, name: &str) -> Result<(), AppError> {
        self.0.lock().unwrap().remove(&format!("{id}/{name}"));
        Ok(())
    }
}
