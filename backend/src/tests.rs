//! Tests de las acciones de conexiones con SQLite en memoria y un llavero falso.

use std::collections::HashMap;

use serde_json::json;

use crate::infrastructure::credentials::memory_store::MemoryStore;
use crate::infrastructure::storage::{LocalDatabase, SqliteConnectionRepository};
use crate::modules::connections::actions::connect::Connect;
use crate::modules::connections::actions::delete_connection::DeleteConnection;
use crate::modules::connections::actions::save_connection::SaveConnection;
use crate::modules::connections::dtos::ConnectionDraft;
use crate::modules::connections::sessions::SessionRegistry;
use crate::modules::shared::ports::{ConnectionRepository, CredentialStore, DbDriver, DriverRegistry};

/// Sin drivers: conectar solo hace la parte de conexiones guardadas.
struct NoDrivers;
impl DriverRegistry for NoDrivers {
    fn driver(&self, _: &str) -> Option<std::sync::Arc<dyn DbDriver>> {
        None
    }
}

fn draft(value: serde_json::Value) -> ConnectionDraft {
    serde_json::from_value(value).unwrap()
}

fn setup() -> (SqliteConnectionRepository, MemoryStore) {
    (SqliteConnectionRepository::new(LocalDatabase::in_memory()), MemoryStore::default())
}

#[test]
fn guarda_sin_secretos_en_la_base_y_con_ellos_en_el_llavero() {
    let (repo, keys) = setup();
    let saved = SaveConnection { repo: &repo, secrets: &keys }
        .execute(draft(json!({
            "name": "Local", "engine": "postgres", "host": "localhost", "port": 5432,
            "secrets": { "password": "s3cr3t" }, "saveSecrets": true, "savedSecrets": []
        })))
        .unwrap();

    assert_eq!(saved.saved_secrets, vec!["password"]);
    assert_eq!(keys.get(&saved.id, "password").unwrap().as_deref(), Some("s3cr3t"));
    let stored = serde_json::to_string(&repo.find(&saved.id).unwrap().unwrap()).unwrap();
    assert!(!stored.contains("s3cr3t"), "la contraseña no debe acabar en SQLite");
    assert!(stored.contains("\"host\":\"localhost\""), "los campos del motor se conservan");
}

#[test]
fn editar_sin_guardar_secretos_los_borra_del_llavero() {
    let (repo, keys) = setup();
    let save = SaveConnection { repo: &repo, secrets: &keys };
    let c = save
        .execute(draft(json!({ "name": "A", "engine": "mysql", "secrets": { "password": "x" }, "saveSecrets": true })))
        .unwrap();
    let edited = save
        .execute(draft(json!({ "id": c.id, "name": "A2", "engine": "mysql", "saveSecrets": false })))
        .unwrap();

    assert!(edited.saved_secrets.is_empty());
    assert_eq!(edited.created_at, c.created_at);
    assert_eq!(keys.get(&c.id, "password").unwrap(), None);
    assert_eq!(repo.list().unwrap().len(), 1);
}

#[tokio::test]
async fn conectar_recuerda_la_contrasena_si_se_pide() {
    let (repo, keys) = setup();
    let c = SaveConnection { repo: &repo, secrets: &keys }
        .execute(draft(json!({ "name": "B", "engine": "postgres", "saveSecrets": false })))
        .unwrap();
    let provided = HashMap::from([("password".to_string(), "pw".to_string())]);
    let sessions = SessionRegistry::default();
    let connected = Connect { repo: &repo, secrets: &keys, drivers: &NoDrivers, sessions: &sessions }
        .execute(&c.id, provided, true)
        .await
        .unwrap();

    assert_eq!(connected.saved_secrets, vec!["password"]);
    assert!(connected.last_used_at.is_some());
    assert_eq!(keys.get(&c.id, "password").unwrap().as_deref(), Some("pw"));
}

#[tokio::test]
async fn conectar_falla_si_el_secreto_guardado_desaparecio() {
    let (repo, keys) = setup();
    let c = SaveConnection { repo: &repo, secrets: &keys }
        .execute(draft(json!({ "name": "C", "engine": "postgres", "secrets": { "password": "pw" }, "saveSecrets": true })))
        .unwrap();
    keys.delete(&c.id, "password").unwrap();

    let sessions = SessionRegistry::default();
    let err = Connect { repo: &repo, secrets: &keys, drivers: &NoDrivers, sessions: &sessions }
        .execute(&c.id, HashMap::new(), false)
        .await
        .unwrap_err();
    assert_eq!(err.code.as_deref(), Some("SECRET_MISSING"));
}

#[test]
fn borrar_quita_la_conexion_y_sus_secretos() {
    let (repo, keys) = setup();
    let c = SaveConnection { repo: &repo, secrets: &keys }
        .execute(draft(json!({ "name": "D", "engine": "postgres", "secrets": { "password": "pw" }, "saveSecrets": true })))
        .unwrap();
    DeleteConnection { repo: &repo, secrets: &keys }.execute(&c.id).unwrap();

    assert!(repo.list().unwrap().is_empty());
    assert_eq!(keys.get(&c.id, "password").unwrap(), None);
}

/// Usa el llavero real del sistema: `cargo test -- --ignored`.
#[test]
#[ignore]
fn llavero_del_sistema_guarda_lee_y_borra() {
    use crate::infrastructure::credentials::KeyringStore;
    let id = "conn-test-llavero";
    KeyringStore.set(id, "password", "temporal").unwrap();
    assert_eq!(KeyringStore.get(id, "password").unwrap().as_deref(), Some("temporal"));
    KeyringStore.delete(id, "password").unwrap();
    assert_eq!(KeyringStore.get(id, "password").unwrap(), None);
    KeyringStore.delete(id, "password").unwrap(); // borrar lo que no existe no falla
}
