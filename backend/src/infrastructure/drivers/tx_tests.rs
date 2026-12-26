//! Lo mismo en todos los motores: una transacción que el script deja abierta se deshace, se avisa y no afecta a lo
//! siguiente. Cada motor llama a [`check`] desde sus tests.

use std::sync::Arc;

use serde_json::{json, Value};
use tokio_util::sync::CancellationToken;

use crate::modules::query::dtos::{QueryResult, RunQueryRequest};
use crate::modules::shared::db_message::Severity;
use crate::modules::shared::errors::AppError;
use crate::modules::shared::ports::DbSession;

async fn run(s: &Arc<dyn DbSession>, sql: &str) -> Result<Vec<QueryResult>, AppError> {
    let req = RunQueryRequest { database: String::new(), sql: sql.into(), limit: Some(100), offset: 0, timeout_sec: Some(20) };
    s.run(&req, CancellationToken::new()).await
}

async fn value(s: &Arc<dyn DbSession>, id: u8) -> Value {
    run(s, &format!("select v from nodidb_tx where id = {id}")).await.unwrap()[0].rows[0][0].clone()
}

fn warned(r: &[QueryResult]) -> bool {
    r.last().unwrap().messages.iter().any(|m| m.severity == Severity::Warning && m.message.contains("deshecho"))
}

/// `s` y `other`: dos sesiones con permiso de escritura sobre la misma base. `begin`: cómo se abre la transacción.
pub async fn check(s: Arc<dyn DbSession>, other: Arc<dyn DbSession>, begin: &str) {
    run(&s, "drop table if exists nodidb_tx").await.unwrap();
    run(&s, "create table nodidb_tx (id int primary key, v varchar(20))").await.unwrap();
    run(&s, "insert into nodidb_tx values (1, 'a'), (2, 'b'), (3, 'c')").await.unwrap();

    // Sin COMMIT: se avisa y no queda nada, ni siquiera tras consultar o confirmar después.
    let r = run(&s, &format!("{begin}; update nodidb_tx set v = 'x' where id = 1")).await.unwrap();
    assert!(warned(&r), "{r:?}");
    assert_eq!(value(&s, 1).await, json!("a"));
    let _ = run(&s, "commit").await;
    assert_eq!(value(&other, 1).await, json!("a"));

    // Una consulta dentro de la transacción ve los cambios y no la confirma.
    let look = format!("{begin}; update nodidb_tx set v = 'x' where id = 1; select v from nodidb_tx where id = 1");
    let r = run(&s, &format!("{look}; rollback")).await.unwrap();
    assert!(r.iter().any(|r| r.rows == vec![vec![json!("x")]]), "{r:?}");
    assert!(!warned(&r), "{r:?}");
    assert_eq!(value(&other, 1).await, json!("a"));
    let r = run(&s, &format!("{look}; commit")).await.unwrap();
    assert!(!warned(&r), "{r:?}");
    assert_eq!(value(&other, 1).await, json!("x"));

    // Error a mitad: se deshace, se avisa junto al error y la conexión sigue sirviendo.
    let e = run(&s, &format!("{begin}; update nodidb_tx set v = 'y' where id = 2; select * from nodidb_no_existe; commit")).await.unwrap_err();
    assert!(e.notices.iter().any(|m| m.message.contains("deshecho")) || e.message.contains("deshizo"), "{e:?}");
    assert_eq!(value(&s, 2).await, json!("b"));
    run(&s, "update nodidb_tx set v = 'z' where id = 3").await.unwrap();
    assert_eq!(value(&other, 3).await, json!("z"));
    run(&other, "update nodidb_tx set v = 'w' where id = 3").await.unwrap();
    assert_eq!(value(&s, 3).await, json!("w"));
    run(&s, "drop table nodidb_tx").await.unwrap();
    other.close().await;
    s.close().await;
}
