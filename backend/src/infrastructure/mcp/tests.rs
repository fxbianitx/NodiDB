//! Protocolo MCP y servidor HTTP con herramientas de prueba (sin base de datos).

use std::sync::Arc;

use async_trait::async_trait;
use http_body_util::{BodyExt, Full};
use hyper::body::Bytes;
use hyper::Request;
use hyper_util::rt::TokioIo;
use serde_json::{json, Value};

use super::http::{authorized, origin_allowed, start, PATH};
use super::protocol::{handle, handle_body, ToolHost};
use crate::modules::shared::errors::AppError;

struct Echo;

#[async_trait]
impl ToolHost for Echo {
    fn tools(&self) -> Value {
        json!([{ "name": "echo", "inputSchema": { "type": "object" } }])
    }
    async fn call(&self, name: &str, args: Value) -> Result<Value, AppError> {
        match name {
            "echo" => Ok(args),
            _ => Err(AppError::new("no existe").with_code("VALIDATION")),
        }
    }
}

#[tokio::test]
async fn inicializa_lista_y_llama() {
    let init = handle(&Echo, json!({ "jsonrpc": "2.0", "id": 1, "method": "initialize", "params": { "protocolVersion": "2025-03-26", "capabilities": {}, "clientInfo": { "name": "t", "version": "1" } } })).await.unwrap();
    assert_eq!(init["result"]["protocolVersion"], "2025-03-26");
    assert_eq!(init["result"]["serverInfo"]["name"], "nodidb");
    let unknown = handle(&Echo, json!({ "jsonrpc": "2.0", "id": 2, "method": "initialize", "params": { "protocolVersion": "1999-01-01" } })).await.unwrap();
    assert_eq!(unknown["result"]["protocolVersion"], "2025-06-18");

    assert!(handle(&Echo, json!({ "jsonrpc": "2.0", "method": "notifications/initialized" })).await.is_none());

    let list = handle(&Echo, json!({ "jsonrpc": "2.0", "id": "a", "method": "tools/list" })).await.unwrap();
    assert_eq!(list["id"], "a");
    assert_eq!(list["result"]["tools"][0]["name"], "echo");

    let ok = handle(&Echo, json!({ "jsonrpc": "2.0", "id": 3, "method": "tools/call", "params": { "name": "echo", "arguments": { "x": 1 } } })).await.unwrap();
    assert_eq!(ok["result"]["isError"], false);
    assert_eq!(ok["result"]["content"][0]["text"], "{\"x\":1}");

    let bad = handle(&Echo, json!({ "jsonrpc": "2.0", "id": 4, "method": "tools/call", "params": { "name": "otra" } })).await.unwrap();
    assert_eq!(bad["result"]["isError"], true);
    assert_eq!(bad["result"]["content"][0]["text"], "[VALIDATION] no existe");

    let missing = handle(&Echo, json!({ "jsonrpc": "2.0", "id": 5, "method": "resources/list" })).await.unwrap();
    assert_eq!(missing["error"]["code"], -32601);

    let batch = handle_body(&Echo, json!([{ "jsonrpc": "2.0", "id": 6, "method": "ping" }, { "jsonrpc": "2.0", "method": "notifications/x" }])).await.unwrap();
    assert_eq!(batch.as_array().unwrap().len(), 1);
}

#[test]
fn clave_y_origen() {
    assert!(authorized(Some("Bearer abc"), "abc"));
    assert!(!authorized(Some("Bearer abd"), "abc"));
    assert!(!authorized(Some("abc"), "abc"));
    assert!(!authorized(None, "abc"));
    assert!(!authorized(Some("Bearer "), ""), "sin clave configurada no entra nadie");
    assert!(origin_allowed(None));
    assert!(origin_allowed(Some("http://localhost:3000")));
    assert!(origin_allowed(Some("http://127.0.0.1")));
    assert!(!origin_allowed(Some("https://evil.example")));
    assert!(!origin_allowed(Some("null")));
}

async fn post(port: u16, token: Option<&str>, origin: Option<&str>, body: &str) -> (u16, String) {
    let stream = tokio::net::TcpStream::connect(("127.0.0.1", port)).await.unwrap();
    let (mut sender, conn) = hyper::client::conn::http1::handshake(TokioIo::new(stream)).await.unwrap();
    tokio::spawn(conn);
    let mut req = Request::post(PATH).header("host", "127.0.0.1").header("content-type", "application/json");
    if let Some(t) = token {
        req = req.header("authorization", format!("Bearer {t}"));
    }
    if let Some(o) = origin {
        req = req.header("origin", o);
    }
    let res = sender.send_request(req.body(Full::new(Bytes::from(body.to_string()))).unwrap()).await.unwrap();
    let status = res.status().as_u16();
    let bytes = res.into_body().collect().await.unwrap().to_bytes();
    (status, String::from_utf8_lossy(&bytes).into_owned())
}

#[tokio::test]
async fn servidor_http_con_clave() {
    let server = start(Arc::new(Echo), 0, "secreta".into()).await.unwrap();
    let port = server.port;
    let ping = r#"{"jsonrpc":"2.0","id":1,"method":"ping"}"#;

    let (status, body) = post(port, Some("secreta"), None, ping).await;
    assert_eq!(status, 200);
    assert_eq!(serde_json::from_str::<Value>(&body).unwrap()["result"], json!({}));

    assert_eq!(post(port, None, None, ping).await.0, 401);
    assert_eq!(post(port, Some("otra"), None, ping).await.0, 401);
    assert_eq!(post(port, Some("secreta"), Some("https://evil.example"), ping).await.0, 403);
    assert_eq!(post(port, Some("secreta"), None, r#"{"jsonrpc":"2.0","method":"notifications/initialized"}"#).await.0, 202);
    assert_eq!(post(port, Some("secreta"), None, "{no es json").await.0, 400);

    // Al parar se suelta el puerto y se puede volver a abrir.
    server.stop().await;
    let again = start(Arc::new(Echo), port, "x".into()).await.unwrap();
    again.stop().await;
}

#[tokio::test]
async fn puente_stdio_reenvia_o_explica_el_fallo() {
    use super::bridge::forward;
    use crate::modules::agents::settings::AgentSettings;
    let server = start(Arc::new(Echo), 0, "k".into()).await.unwrap();
    let on = AgentSettings { enabled: true, port: server.port, token: "k".into(), ..Default::default() };
    let ping = r#"{"jsonrpc":"2.0","id":7,"method":"ping"}"#;

    let out = forward(&on, ping).await.unwrap();
    assert_eq!(serde_json::from_str::<Value>(&out).unwrap()["id"], 7);
    assert!(forward(&on, r#"{"jsonrpc":"2.0","method":"notifications/initialized"}"#).await.is_none());

    let wrong = AgentSettings { token: "otra".into(), ..on.clone() };
    assert!(forward(&wrong, ping).await.unwrap().contains("rechazó la clave"));
    let off = AgentSettings { enabled: false, ..on.clone() };
    let msg: Value = serde_json::from_str(&forward(&off, ping).await.unwrap()).unwrap();
    assert_eq!(msg["id"], 7);
    assert!(msg["error"]["message"].as_str().unwrap().contains("desactivados"));

    server.stop().await;
    assert!(forward(&on, ping).await.unwrap().contains("no está abierta"));
}

mod clientes {
    use std::path::PathBuf;

    use serde_json::{json, Value};

    use crate::infrastructure::mcp::clients::{find, refresh_connected, Dirs, Server};

    fn dirs(name: &str) -> Dirs {
        let base = std::env::temp_dir().join(format!("nodidb-clients-{name}-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&base);
        std::fs::create_dir_all(base.join("home")).unwrap();
        std::fs::create_dir_all(base.join("config")).unwrap();
        Dirs { home: base.join("home"), config: base.join("config"), wsl_home: None }
    }

    fn read(p: &PathBuf) -> Value {
        serde_json::from_str(&std::fs::read_to_string(p).unwrap()).unwrap()
    }

    const S: Server = Server { url: "http://127.0.0.1:47615/mcp", token: "k1", executable: "/apps/nodidb" };

    #[test]
    fn conecta_sin_tocar_el_resto_y_desconecta() {
        let d = dirs("claude");
        let path = d.home.join(".claude.json");
        // Archivo de Claude Code con otras claves y otro servidor: se conservan, en el mismo orden.
        std::fs::write(&path, r#"{"zeta":1,"mcpServers":{"otro":{"command":"x"}},"alfa":true}"#).unwrap();
        let c = find("claude-code").unwrap();
        assert!(!c.state(&d, &S).connected);
        assert!(c.state(&d, &S).installed, "existe su archivo");

        c.connect(&d, &S).unwrap();
        let v = read(&path);
        assert_eq!(v["mcpServers"]["nodidb"], json!({ "type": "http", "url": S.url, "headers": { "Authorization": "Bearer k1" } }));
        assert_eq!(v["mcpServers"]["otro"], json!({ "command": "x" }));
        let keys: Vec<&String> = v.as_object().unwrap().keys().collect();
        assert_eq!(keys, ["zeta", "mcpServers", "alfa"]);
        assert!(d.home.join(".claude.json.nodidb.bak").exists(), "copia antes de modificar");
        let state = c.state(&d, &S);
        assert!(state.connected && !state.outdated);

        // Clave nueva: queda desactualizado y refresh lo arregla.
        let s2 = Server { token: "k2", ..S };
        assert!(c.state(&d, &s2).outdated);
        assert!(refresh_connected(&d, &s2).is_empty());
        assert_eq!(read(&path)["mcpServers"]["nodidb"]["headers"]["Authorization"], "Bearer k2");

        c.disconnect(&d).unwrap();
        let v = read(&path);
        assert!(v["mcpServers"].get("nodidb").is_none());
        assert_eq!(v["mcpServers"]["otro"], json!({ "command": "x" }));
    }

    #[test]
    fn crea_el_archivo_si_no_existe_con_la_forma_de_cada_cliente() {
        let d = dirs("nuevos");
        let desktop = find("claude-desktop").unwrap();
        assert!(!desktop.state(&d, &S).installed);
        desktop.connect(&d, &S).unwrap();
        assert_eq!(read(&desktop.path(&d))["mcpServers"]["nodidb"], json!({ "command": "/apps/nodidb", "args": ["mcp"] }));

        let cursor = find("cursor").unwrap();
        cursor.connect(&d, &S).unwrap();
        assert_eq!(read(&cursor.path(&d))["mcpServers"]["nodidb"]["url"], S.url);

        let vscode = find("vscode").unwrap();
        vscode.connect(&d, &S).unwrap();
        assert_eq!(read(&vscode.path(&d))["servers"]["nodidb"]["type"], "http");

        // El puente no lleva clave: cambiarla no lo deja desactualizado.
        assert!(!desktop.state(&d, &Server { token: "otra", ..S }).outdated);
        // Desconectar algo que no estaba no falla.
        find("claude-code").unwrap().disconnect(&d).unwrap();
    }

    #[test]
    fn no_toca_un_archivo_que_no_entiende() {
        let d = dirs("jsonc");
        let path = d.config.join("Code/User/mcp.json");
        std::fs::create_dir_all(path.parent().unwrap()).unwrap();
        let original = "{\n  // comentario\n  \"servers\": {}\n}\n";
        std::fs::write(&path, original).unwrap();
        let e = find("vscode").unwrap().connect(&d, &S).unwrap_err();
        assert_eq!(e.code.as_deref(), Some("CLIENT_CONFIG"));
        assert_eq!(std::fs::read_to_string(&path).unwrap(), original);
        assert!(find("nada").is_err());
    }

    #[cfg(windows)]
    #[test]
    fn claude_code_en_wsl_usa_el_puente_y_espera_a_que_wsl_este_en_marcha() {
        let mut d = dirs("wsl");
        let c = find("claude-code-wsl").unwrap();
        // WSL apagado: no se toca nada (ni el directorio actual).
        assert!(!c.state(&d, &S).installed);
        assert_eq!(c.connect(&d, &S).unwrap_err().code.as_deref(), Some("VALIDATION"));

        d.wsl_home = Some(d.home.join("wsl"));
        let exe = Server { executable: r"C:\Program Files\NodiDB\nodidb.exe", ..S };
        c.connect(&d, &exe).unwrap();
        let entry = &read(&d.home.join("wsl").join(".claude.json"))["mcpServers"]["nodidb"];
        assert_eq!(*entry, json!({ "type": "stdio", "command": "/mnt/c/Program Files/NodiDB/nodidb.exe", "args": ["mcp"] }));
        assert!(c.state(&d, &exe).connected);
    }

    #[cfg(unix)]
    #[test]
    fn conserva_los_permisos() {
        use std::os::unix::fs::PermissionsExt;
        let d = dirs("permisos");
        let path = d.home.join(".claude.json");
        std::fs::write(&path, "{}").unwrap();
        std::fs::set_permissions(&path, std::fs::Permissions::from_mode(0o600)).unwrap();
        find("claude-code").unwrap().connect(&d, &S).unwrap();
        assert_eq!(std::fs::metadata(&path).unwrap().permissions().mode() & 0o777, 0o600);
    }
}
