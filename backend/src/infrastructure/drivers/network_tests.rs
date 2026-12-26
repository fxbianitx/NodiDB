//! Suspender el equipo o cambiar de red, en todos los motores de red: las conexiones que había dejan de contestar o
//! se cortan, y la siguiente consulta tiene que salir bien sin que el usuario haga nada. Necesitan los servidores de
//! prueba: `cargo test -- --ignored network_tests`.

use std::collections::HashMap;
use std::sync::Arc;
use std::time::{Duration, Instant};

use tokio::io::{AsyncReadExt, AsyncWriteExt};
use tokio::net::{TcpListener, TcpStream};
use tokio::sync::watch;
use tokio_util::sync::CancellationToken;

use super::Drivers;
use crate::modules::query::dtos::RunQueryRequest;
use crate::modules::shared::ports::{ConnectConfig, DbSession, DriverRegistry, SshSettings, SslSettings};

#[derive(Clone, Copy, PartialEq, Debug)]
enum Net {
    Up,
    /// Lo abierto se corta.
    Cut,
    /// Lo abierto deja de contestar sin cerrarse (lo que pasa al cambiar de red).
    Silent,
}

/// Puerto intermedio cuya red se puede estropear para las conexiones abiertas; las nuevas funcionan.
struct Flaky {
    port: u16,
    state: Arc<std::sync::Mutex<watch::Sender<Net>>>,
}

impl Flaky {
    async fn to(target: u16) -> Self {
        let listener = TcpListener::bind("127.0.0.1:0").await.unwrap();
        let port = listener.local_addr().unwrap().port();
        let state = Arc::new(std::sync::Mutex::new(watch::channel(Net::Up).0));
        let shared = state.clone();
        tokio::spawn(async move {
            while let Ok((client, _)) = listener.accept().await {
                let net = shared.lock().unwrap().subscribe();
                tokio::spawn(async move {
                    let Ok(server) = TcpStream::connect(("127.0.0.1", target)).await else { return };
                    let ((cr, cw), (sr, sw)) = (client.into_split(), server.into_split());
                    tokio::join!(pump(cr, sw, net.clone()), pump(sr, cw, net));
                });
            }
        });
        Self { port, state }
    }

    fn break_open(&self, how: Net) {
        let mut state = self.state.lock().unwrap();
        state.send_replace(how);
        *state = watch::channel(Net::Up).0;
    }
}

async fn pump(mut from: tokio::net::tcp::OwnedReadHalf, mut to: tokio::net::tcp::OwnedWriteHalf, mut net: watch::Receiver<Net>) {
    let mut buf = vec![0; 65536];
    loop {
        // El emisor se suelta después de avisar: lo último que dijo sigue valiendo.
        let now = *net.borrow();
        match now {
            Net::Cut => return,
            Net::Silent => return std::future::pending().await,
            Net::Up => {}
        }
        tokio::select! {
            changed = net.changed() => if changed.is_err() && *net.borrow() == Net::Up { return },
            n = from.read(&mut buf) => match n {
                Ok(n) if n > 0 => if to.write_all(&buf[..n]).await.is_err() { return },
                _ => return,
            }
        }
    }
}

fn cfg(engine: &str, port: u16, database: &str, user: &str, password: &str) -> ConnectConfig {
    ConnectConfig {
        engine: engine.into(),
        host: "127.0.0.1".into(),
        port,
        database: database.into(),
        user: user.into(),
        secrets: HashMap::from([("password".to_string(), password.to_string())]),
        connect_timeout_sec: 10,
        ..Default::default()
    }
}

async fn ask(s: &Arc<dyn DbSession>, sql: &str, cancel: CancellationToken) -> Result<(), String> {
    let req = RunQueryRequest { database: String::new(), sql: sql.into(), limit: Some(10), offset: 0, timeout_sec: Some(60) };
    match tokio::time::timeout(Duration::from_secs(25), s.run(&req, cancel)).await {
        Ok(r) => r.map(|_| ()).map_err(|e| e.message),
        Err(_) => Err("colgada".into()),
    }
}

/// `slow`: una consulta larga, para cancelarla con la red ya muerta.
async fn check(net: &Flaky, c: ConnectConfig, sql: &str, slow: Option<&str>) {
    let engine = c.engine.clone();
    let known_hosts = std::env::temp_dir().join(format!("nodidb-known-hosts-red-{engine}-{}", std::process::id()));
    let s = Drivers { known_hosts }.driver(&engine).unwrap().open(c).await.unwrap();
    let schema = s.list_schemas("").await.unwrap();
    for how in [Net::Cut, Net::Silent] {
        ask(&s, sql, CancellationToken::new()).await.unwrap();
        net.break_open(how);
        tokio::time::sleep(Duration::from_millis(5_300)).await;
        let started = Instant::now();
        assert_eq!(ask(&s, sql, CancellationToken::new()).await, Ok(()), "{engine} {how:?}");
        // El explorador va por su propia conexión en algunos motores.
        let again = tokio::time::timeout(Duration::from_secs(25), s.list_schemas("")).await.expect("explorador colgado").unwrap();
        assert_eq!(again.len(), schema.len(), "{engine} {how:?}");
        assert!(started.elapsed() < Duration::from_secs(20), "{engine} {how:?}: {:?}", started.elapsed());
    }
    if let Some(slow) = slow {
        let cancel = CancellationToken::new();
        let (stop, port) = (cancel.clone(), net.state.clone());
        tokio::spawn(async move {
            tokio::time::sleep(Duration::from_millis(700)).await;
            port.lock().unwrap().send_replace(Net::Silent);
            stop.cancel();
        });
        assert_ne!(ask(&s, slow, cancel).await, Err("colgada".into()), "{engine}: cancelar con la red muerta");
        *net.state.lock().unwrap() = watch::channel(Net::Up).0;
        assert_eq!(ask(&s, sql, CancellationToken::new()).await, Ok(()), "{engine}: tras cancelar");
    }
    let _ = tokio::time::timeout(Duration::from_secs(25), s.close()).await;
}

macro_rules! red {
    ($name:ident, $port:expr, $cfg:expr, $sql:expr, $slow:expr) => {
        #[tokio::test(flavor = "multi_thread")]
        #[ignore]
        async fn $name() {
            let net = Flaky::to($port).await;
            check(&net, $cfg(net.port), $sql, $slow).await;
        }
    };
}

red!(postgres, 5433, |p| cfg("postgres", p, "tienda", "dev", "dev123"), "select 1", Some("select pg_sleep(40)"));
red!(cockroachdb, 26257, |p| ConnectConfig { ssl: SslSettings { mode: "disable".into(), ..Default::default() }, ..cfg("cockroachdb", p, "defaultdb", "root", "") }, "select 1", Some("select pg_sleep(40)"));
red!(mysql, 3306, |p| cfg("mysql", p, "tienda", "dev", "dev123"), "select 1", Some("select sleep(40)"));
red!(tidb, 4000, |p| ConnectConfig { ssl: SslSettings { mode: "disabled".into(), ..Default::default() }, ..cfg("tidb", p, "test", "root", "") }, "select 1", Some("select sleep(40)"));
red!(mssql, 1433, |p| ConnectConfig { params: serde_json::Map::from_iter([("opt.trustServerCertificate".to_string(), serde_json::json!(true))]), ..cfg("mssql", p, "master", "sa", "Dev12345!") }, "select 1", Some("waitfor delay '00:00:40'"));
red!(clickhouse, 8123, |p| cfg("clickhouse", p, "default", "dev", "dev123"), "select 1", Some("select count() from numbers_mt(1000000000000)"));
red!(libsql, 8087, |p| ConnectConfig { host: format!("http://127.0.0.1:{p}"), auth_method: "none".into(), ..cfg("libsql", 0, "", "", "") }, "select 1", None);
red!(firebird, 3050, |p| cfg("firebird", p, "/var/lib/firebird/data/tienda.fdb", "SYSDBA", "dev123"), "select 1 from rdb$database", Some("select count(*) from rdb$fields a, rdb$fields b, rdb$fields c, rdb$fields d"));
// Por el túnel SSH: lo que se estropea es la conexión con el bastión.
red!(tunel, 2222, |p| ConnectConfig {
    host: "postgres".into(),
    secrets: HashMap::from([("password".to_string(), "dev123".to_string()), ("sshPassword".to_string(), "dev123".to_string())]),
    ssh: SshSettings { enabled: true, host: "127.0.0.1".into(), port: p, user: "dev".into(), auth_method: "password".into(), key_path: String::new() },
    ..cfg("postgres", 5432, "tienda", "dev", "dev123")
}, "select 1", None);
