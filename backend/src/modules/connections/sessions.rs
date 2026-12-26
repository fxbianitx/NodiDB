//! Conexiones abiertas: `id de conexión → sesión del driver`. Una por conexión (una ventana por conexión).
//! Se guarda también la configuración con la que se abrió (secretos incluidos, solo en memoria) para poder
//! reabrirla con otro ajuste («Solo lectura») sin volver a pedir la contraseña.

use std::collections::HashMap;
use std::sync::Arc;

use tokio::sync::Mutex;

use crate::modules::shared::ports::{ConnectConfig, DbSession};

struct Open {
    session: Arc<dyn DbSession>,
    config: ConnectConfig,
}

#[derive(Default)]
pub struct SessionRegistry(Mutex<HashMap<String, Open>>);

impl SessionRegistry {
    pub async fn get(&self, id: &str) -> Option<Arc<dyn DbSession>> {
        self.0.lock().await.get(id).map(|o| o.session.clone())
    }

    /// Configuración con la que se abrió la sesión de esa conexión (si está abierta).
    pub async fn config(&self, id: &str) -> Option<ConnectConfig> {
        self.0.lock().await.get(id).map(|o| o.config.clone())
    }

    /// Guarda la sesión; si ya había una para esa conexión, la cierra en segundo plano: `close` puede esperar a
    /// que acabe una consulta larga (MySQL espera a que vuelvan las conexiones del pool) y la sesión nueva ya
    /// sirve, así que cambiar «Solo lectura» no tiene por qué esperarla.
    pub async fn insert(&self, id: &str, session: Arc<dyn DbSession>, config: ConnectConfig) {
        let old = self.0.lock().await.insert(id.to_string(), Open { session, config });
        if let Some(old) = old {
            tokio::spawn(async move { old.session.close().await });
        }
    }

    /// El candado se suelta antes de cerrar: si no, los comandos de todas las conexiones esperarían también.
    pub async fn remove(&self, id: &str) {
        let old = self.0.lock().await.remove(id);
        if let Some(old) = old {
            old.session.close().await;
        }
    }
}
