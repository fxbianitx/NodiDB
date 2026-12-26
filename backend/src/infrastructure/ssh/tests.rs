//! Contra el bastión de `docker/ssh` (puerto 2222), que llega a `postgres:5432` y `mysql:3306` por la red de
//! Docker: esos nombres solo existen desde el bastión, así que si conecta es que pasó por el túnel.
//! `docker compose -f docker/compose.yaml up -d --build ssh postgres mysql` y `cargo test -- --ignored ssh`.

use std::collections::HashMap;
use std::path::PathBuf;

use tokio_util::sync::CancellationToken;

use crate::infrastructure::drivers::Drivers;
use crate::modules::query::dtos::RunQueryRequest;
use crate::modules::shared::ports::{ConnectConfig, DriverRegistry, SshSettings};

const KEY: &str = concat!(env!("CARGO_MANIFEST_DIR"), "/../docker/ssh/id_ed25519");
const ENCRYPTED_KEY: &str = concat!(env!("CARGO_MANIFEST_DIR"), "/../docker/ssh/id_ed25519_cifrada");

/// `known_hosts` vacío y propio de cada test.
fn known_hosts(name: &str) -> PathBuf {
    let path = std::env::temp_dir().join(format!("nodidb-known-hosts-{name}-{}", std::process::id()));
    let _ = std::fs::remove_file(&path);
    path
}

fn cfg(engine: &str, host: &str, port: u16, auth: &str, key_path: &str, secrets: &[(&str, &str)]) -> ConnectConfig {
    let mut all: HashMap<String, String> = HashMap::from([("password".into(), "dev123".into())]);
    all.extend(secrets.iter().map(|(k, v)| (k.to_string(), v.to_string())));
    ConnectConfig {
        engine: engine.into(),
        host: host.into(),
        port,
        database: "tienda".into(),
        user: "dev".into(),
        auth_method: "password".into(),
        secrets: all,
        ssh: SshSettings {
            enabled: true,
            host: "127.0.0.1".into(),
            port: 2222,
            user: "dev".into(),
            auth_method: auth.into(),
            key_path: key_path.into(),
        },
        ..Default::default()
    }
}

fn select(sql: &str) -> RunQueryRequest {
    RunQueryRequest { database: String::new(), sql: sql.into(), limit: Some(10), offset: 0, timeout_sec: None }
}

#[tokio::test]
#[ignore]
async fn ssh_postgres_con_contrasena() {
    let file = known_hosts("pg");
    let drivers = Drivers { known_hosts: file.clone() };
    let pg = drivers.driver("postgres").unwrap();
    let c = cfg("postgres", "postgres", 5432, "password", "", &[("sshPassword", "dev123")]);

    let info = pg.test(&c).await.unwrap();
    assert!(info.version.starts_with("PostgreSQL 16"), "{}", info.version);
    // La huella del bastión queda apuntada en el known_hosts de NodiDB.
    assert!(std::fs::read_to_string(&file).unwrap().contains("[127.0.0.1]:2222"));

    let s = pg.open(c).await.unwrap();
    let r = s.run(&select("select count(*) from customers"), CancellationToken::new()).await.unwrap();
    assert_eq!(r[0].rows.len(), 1);
    assert!(s.list_databases().await.unwrap().iter().any(|d| d.name == "tienda"));
    s.close().await;
}

#[tokio::test]
#[ignore]
async fn ssh_mysql_con_clave() {
    let drivers = Drivers { known_hosts: known_hosts("my") };
    let my = drivers.driver("mysql").unwrap();
    // Puerto vacío: el del motor (3306) visto desde el bastión.
    let c = cfg("mysql", "mysql", 0, "key", KEY, &[]);
    let s = my.open(c).await.unwrap();
    let r = s.run(&select("select @@hostname, 1"), CancellationToken::new()).await.unwrap();
    assert_eq!(r[0].rows[0][1], serde_json::json!(1));
    s.close().await;
}

#[tokio::test]
#[ignore]
async fn ssh_clave_cifrada_necesita_su_frase() {
    let drivers = Drivers { known_hosts: known_hosts("frase") };
    let pg = drivers.driver("postgres").unwrap();
    let err = pg.test(&cfg("postgres", "postgres", 5432, "key", ENCRYPTED_KEY, &[])).await.err().unwrap();
    assert!(err.message.contains("Frase de la clave"), "{}", err.message);
    let ok = pg.test(&cfg("postgres", "postgres", 5432, "key", ENCRYPTED_KEY, &[("sshPassphrase", "frase123")])).await;
    assert!(ok.is_ok(), "{:?}", ok.err());
}

#[tokio::test]
#[ignore]
async fn ssh_errores_claros() {
    let drivers = Drivers { known_hosts: known_hosts("errores") };
    let pg = drivers.driver("postgres").unwrap();

    let err = pg.test(&cfg("postgres", "postgres", 5432, "password", "", &[("sshPassword", "mala")])).await.err().unwrap();
    assert_eq!(err.code.as_deref(), Some("SSH"));
    assert!(err.message.contains("rechazó el acceso"), "{}", err.message);

    // El bastión no llega a esa base.
    let err = pg.test(&cfg("postgres", "no-existe", 5432, "key", KEY, &[])).await.err().unwrap();
    assert!(err.message.contains("no se llega a no-existe:5432"), "{}", err.message);

    let mut off = cfg("postgres", "postgres", 5432, "key", KEY, &[]);
    off.ssh.port = 2299;
    let err = pg.test(&off).await.err().unwrap();
    assert!(err.message.contains("No se pudo conectar al servidor SSH"), "{}", err.message);
}

#[tokio::test]
#[ignore]
async fn ssh_rechaza_huella_cambiada() {
    let file = known_hosts("huella");
    // Otra clave ed25519 apuntada para el bastión: como si el servidor hubiera cambiado.
    let other = std::fs::read_to_string(concat!(env!("CARGO_MANIFEST_DIR"), "/../docker/ssh/authorized_keys")).unwrap();
    let fake = other.lines().next().unwrap().split_whitespace().take(2).collect::<Vec<_>>().join(" ");
    std::fs::write(&file, format!("[127.0.0.1]:2222 {fake}\n")).unwrap();

    let drivers = Drivers { known_hosts: file };
    let err = drivers.driver("postgres").unwrap().test(&cfg("postgres", "postgres", 5432, "key", KEY, &[])).await.err().unwrap();
    assert!(err.message.contains("ha cambiado"), "{}", err.message);
}
