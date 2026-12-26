//! Avisos del servidor (RAISE NOTICE, WARNING, «ya existe, se omite»…). tokio-postgres los entrega por la
//! conexión, no por la consulta, y el pool los descartaba. Aquí cada conexión del pool guarda los suyos en un
//! buzón, localizable por el PID del backend, y `run` los recoge después de cada sentencia.

use std::collections::HashMap;
use std::sync::atomic::{AtomicI32, Ordering};
use std::sync::{Arc, Mutex};

use deadpool_postgres::Connect;
use futures_util::future::BoxFuture;
use futures_util::StreamExt;
use postgres_native_tls::MakeTlsConnector;
use tokio::task::JoinHandle;
use tokio_postgres::{AsyncMessage, Client, Config, Error};

use super::errors::db_message;
use crate::modules::shared::db_message::DbMessage;

pub type Mailbox = Arc<Mutex<Vec<DbMessage>>>;

/// PID del backend, solo como clave del buzón. PostgreSQL lo da como `int4`; CockroachDB, como `int8` (y grande):
/// se pide como `int8` y se recorta, que para una clave basta.
pub async fn backend_pid(client: &Client) -> Result<i32, Error> {
    let pid: i64 = client.query_one("SELECT pg_backend_pid()::int8", &[]).await?.get(0);
    Ok(pid as i32)
}

/// Buzones de avisos de las conexiones vivas, por PID del backend.
#[derive(Default)]
pub struct NoticeHub {
    by_pid: Mutex<HashMap<i32, Mailbox>>,
}

impl NoticeHub {
    pub fn mailbox(&self, pid: i32) -> Option<Mailbox> {
        self.by_pid.lock().unwrap_or_else(|e| e.into_inner()).get(&pid).cloned()
    }

    fn insert(&self, pid: i32, mailbox: Mailbox) {
        self.by_pid.lock().unwrap_or_else(|e| e.into_inner()).insert(pid, mailbox);
    }

    fn remove(&self, pid: i32) {
        self.by_pid.lock().unwrap_or_else(|e| e.into_inner()).remove(&pid);
    }
}

/// Vacía el buzón y devuelve lo recibido.
pub fn take(mailbox: &Option<Mailbox>) -> Vec<DbMessage> {
    mailbox.as_ref().map(|m| std::mem::take(&mut *m.lock().unwrap_or_else(|e| e.into_inner()))).unwrap_or_default()
}

/// Conecta como deadpool, pero atendiendo la conexión a mano para quedarse con los avisos.
pub struct NoticeConnect {
    pub tls: MakeTlsConnector,
    pub hub: Arc<NoticeHub>,
}

impl Connect for NoticeConnect {
    fn connect(&self, pg_config: &Config) -> BoxFuture<'_, Result<(Client, JoinHandle<()>), Error>> {
        let tls = self.tls.clone();
        let pg_config = pg_config.clone();
        let hub = self.hub.clone();
        Box::pin(async move {
            let (client, mut connection) = pg_config.connect(tls).await?;
            let mailbox: Mailbox = Arc::default();
            let pid = Arc::new(AtomicI32::new(0));
            let task = {
                let (mailbox, pid, hub) = (mailbox.clone(), pid.clone(), hub.clone());
                tokio::spawn(async move {
                    let mut messages = futures_util::stream::poll_fn(move |cx| connection.poll_message(cx));
                    while let Some(msg) = messages.next().await {
                        match msg {
                            Ok(AsyncMessage::Notice(n)) => mailbox.lock().unwrap_or_else(|e| e.into_inner()).push(db_message(&n)),
                            Ok(_) => {}
                            Err(_) => break,
                        }
                    }
                    hub.remove(pid.load(Ordering::Relaxed));
                })
            };
            let id = backend_pid(&client).await?;
            pid.store(id, Ordering::Relaxed);
            hub.insert(id, mailbox);
            Ok((client, task))
        })
    }
}
