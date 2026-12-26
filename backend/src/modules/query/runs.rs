//! Ejecuciones en curso: `runId → CancellationToken`, para que `cancel_query` pueda pararlas.

use std::collections::HashMap;
use std::sync::Mutex;

use tokio_util::sync::CancellationToken;

#[derive(Default)]
pub struct RunRegistry(Mutex<HashMap<String, CancellationToken>>);

impl RunRegistry {
    pub fn start(&self, run_id: &str) -> CancellationToken {
        let token = CancellationToken::new();
        self.0.lock().unwrap_or_else(|e| e.into_inner()).insert(run_id.to_string(), token.clone());
        token
    }

    pub fn finish(&self, run_id: &str) {
        self.0.lock().unwrap_or_else(|e| e.into_inner()).remove(run_id);
    }

    /// ¿Hay alguna consulta o exportación en marcha, en cualquier ventana?
    pub fn any(&self) -> bool {
        !self.0.lock().unwrap_or_else(|e| e.into_inner()).is_empty()
    }

    /// Devuelve false si la ejecución ya había terminado.
    pub fn cancel(&self, run_id: &str) -> bool {
        match self.0.lock().unwrap_or_else(|e| e.into_inner()).get(run_id) {
            Some(token) => {
                token.cancel();
                true
            }
            None => false,
        }
    }
}
