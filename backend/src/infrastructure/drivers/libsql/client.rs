//! Cliente HTTP del protocolo Hrana v3 de libSQL (sqld / Turso). Un *stream* del servidor = una conexión SQLite;
//! el `baton` lo continúa entre peticiones (así un script con BEGIN … COMMIT va en la misma conexión).
//! - `describe`: SQLite analiza la sentencia SIN ejecutarla y dice si es de solo lectura (`sqlite3_stmt_readonly`).
//! - `cursor`: ejecuta UNA sentencia (el servidor rechaza varias: `SQL_MANY_STATEMENTS`) y devuelve las filas
//!   línea a línea, así se puede dejar de leer al llegar al límite.

use reqwest::{Response, Url};
use serde_json::{json, Value};

use super::errors::{http_error, hrana_error, status_error};
use crate::infrastructure::drivers::liveness::Http;
use crate::modules::shared::errors::AppError;
use crate::modules::shared::i18n::t;

#[derive(Clone)]
pub struct Client {
    pub http: Http,
    pub base: Url,
    pub token: Option<String>,
}

impl Client {
    async fn post(&self, path: &str, body: Value) -> Result<Response, AppError> {
        let url = self.base.join(path).map_err(|e| AppError::new(t!("driver.invalidUrl", e = e)).with_code("VALIDATION"))?;
        let mut req = self.http.client().post(url).json(&body);
        if let Some(t) = &self.token {
            req = req.bearer_auth(t);
        }
        let resp = req.send().await.map_err(http_error)?;
        if resp.status().is_success() {
            return Ok(resp);
        }
        let status = resp.status();
        Err(status_error(status, &resp.text().await.unwrap_or_default()))
    }

    /// ¿La sentencia es de solo lectura? La analiza SQLite sin ejecutarla. Devuelve también el `baton` nuevo.
    pub async fn describe(&self, baton: Option<String>, sql: &str) -> Result<(bool, Option<String>), AppError> {
        let body = json!({ "baton": baton, "requests": [{ "type": "describe", "sql": sql }] });
        let resp: Value = self.post("v3/pipeline", body).await?.json().await.map_err(http_error)?;
        let baton = resp["baton"].as_str().map(str::to_string);
        let result = &resp["results"][0];
        if result["type"] == "error" {
            return Err(hrana_error(&result["error"]));
        }
        Ok((result["response"]["result"]["is_readonly"].as_bool().unwrap_or(false), baton))
    }

    pub async fn cursor(&self, baton: Option<String>, sql: &str, args: &[String]) -> Result<Cursor, AppError> {
        let args: Vec<Value> = args.iter().map(|a| json!({ "type": "text", "value": a })).collect();
        let body = json!({ "baton": baton, "batch": { "steps": [{ "stmt": { "sql": sql, "args": args, "want_rows": true } }] } });
        let mut c = Cursor { resp: self.post("v3/cursor", body).await?, buf: Vec::new(), done: false, baton: None, cols: Vec::new(), affected: None, ended: false };
        let head = c.json_line().await?.unwrap_or(Value::Null);
        c.baton = head["baton"].as_str().map(str::to_string);
        if let Err(e) = c.begin().await {
            // Sin cerrar el stream, una transacción abierta seguiría bloqueando la base hasta caducar.
            self.close(c.baton.take()).await;
            return Err(e);
        }
        Ok(c)
    }

    /// ¿Hay una transacción abierta en el stream? Devuelve también el `baton` nuevo.
    pub async fn in_transaction(&self, baton: Option<String>) -> Result<(bool, Option<String>), AppError> {
        let body = json!({ "baton": baton, "requests": [{ "type": "get_autocommit" }] });
        let resp: Value = self.post("v3/pipeline", body).await?.json().await.map_err(http_error)?;
        let autocommit = resp["results"][0]["response"]["is_autocommit"].as_bool().unwrap_or(true);
        Ok((!autocommit, resp["baton"].as_str().map(str::to_string)))
    }

    /// Cierra el stream del servidor (si no, caduca solo al rato).
    pub async fn close(&self, baton: Option<String>) {
        if baton.is_some() {
            let _ = self.post("v3/pipeline", json!({ "baton": baton, "requests": [{ "type": "close" }] })).await;
        }
    }

    /// Todas las filas de una consulta pequeña (catálogo), en un stream propio que se cierra al acabar.
    pub async fn fetch(&self, sql: &str, args: &[&str]) -> Result<Vec<Vec<Value>>, AppError> {
        let args: Vec<String> = args.iter().map(|a| a.to_string()).collect();
        let mut c = self.cursor(None, sql, &args).await?;
        let mut rows = Vec::new();
        while let Some(r) = c.row().await? {
            rows.push(r);
        }
        let baton = c.finish().await?;
        self.close(baton).await;
        Ok(rows)
    }
}

/// Respuesta de `cursor`: `step_begin` (columnas), `row`…, `step_end` o `step_error`.
pub struct Cursor {
    resp: Response,
    buf: Vec<u8>,
    done: bool,
    ended: bool,
    pub baton: Option<String>,
    /// (nombre, tipo declarado).
    pub cols: Vec<(String, String)>,
    pub affected: Option<u64>,
}

impl Cursor {
    async fn json_line(&mut self) -> Result<Option<Value>, AppError> {
        loop {
            if let Some(i) = self.buf.iter().position(|b| *b == b'\n') {
                let line: Vec<u8> = self.buf.drain(..=i).collect();
                if line.len() <= 1 {
                    continue;
                }
                return serde_json::from_slice(&line).map(Some).map_err(|e| AppError::new(t!("driver.invalidLibSQLResponse", e = e)));
            }
            if self.done {
                if self.buf.iter().all(u8::is_ascii_whitespace) {
                    return Ok(None);
                }
                let rest = std::mem::take(&mut self.buf);
                return serde_json::from_slice(&rest).map(Some).map_err(|e| AppError::new(t!("driver.invalidLibSQLResponse", e = e)));
            }
            match self.resp.chunk().await.map_err(http_error)? {
                Some(chunk) => self.buf.extend_from_slice(&chunk),
                None => self.done = true,
            }
        }
    }

    async fn begin(&mut self) -> Result<(), AppError> {
        while let Some(e) = self.json_line().await? {
            match e["type"].as_str() {
                Some("step_begin") => {
                    let cols = e["cols"].as_array().cloned().unwrap_or_default();
                    self.cols = cols
                        .iter()
                        .map(|c| (c["name"].as_str().unwrap_or_default().to_string(), c["decltype"].as_str().unwrap_or_default().to_lowercase()))
                        .collect();
                    return Ok(());
                }
                Some("step_error") | Some("error") => return Err(hrana_error(&e["error"])),
                _ => {}
            }
        }
        Err(AppError::new(t!("driver.libSQLClosedTheResponseWithoutA")).with_code("LIBSQL"))
    }

    /// Siguiente fila; `None` al terminar la sentencia.
    pub async fn row(&mut self) -> Result<Option<Vec<Value>>, AppError> {
        if self.ended {
            return Ok(None);
        }
        while let Some(e) = self.json_line().await? {
            match e["type"].as_str() {
                Some("row") => return Ok(Some(e["row"].as_array().cloned().unwrap_or_default())),
                Some("step_end") => {
                    self.ended = true;
                    self.affected = e["affected_row_count"].as_u64();
                    return Ok(None);
                }
                Some("step_error") | Some("error") => return Err(hrana_error(&e["error"])),
                _ => {}
            }
        }
        self.ended = true;
        Ok(None)
    }

    /// Lee lo que quede (para poder seguir usando el stream) y devuelve el `baton`.
    pub async fn finish(mut self) -> Result<Option<String>, AppError> {
        while self.row().await?.is_some() {}
        while self.json_line().await?.is_some() {}
        Ok(self.baton)
    }
}
