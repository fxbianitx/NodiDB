//! Cliente HTTP de ClickHouse. Cada petición lleva UNA sentencia (el servidor rechaza varias: «Multi-statements
//! are not allowed»), sus parámetros (`{nombre:Tipo}` → `param_nombre`) y sus ajustes. Con `read_only`, la
//! petición va con `readonly=1`: el servidor rechaza escrituras, DDL, `INSERT INTO FUNCTION`, `SYSTEM` y cambiar
//! ajustes (incluido `readonly`) desde el SQL.

use reqwest::header::HeaderMap;
use reqwest::{Response, Url};
use serde_json::Value;

use super::errors::{http_error, server_error};
use crate::infrastructure::drivers::liveness::Http;
use crate::modules::shared::errors::AppError;

pub const FORMAT: &str = "JSONCompactEachRowWithNamesAndTypes";

pub enum Auth {
    Password { user: String, password: String },
    Token(String),
}

pub struct Client {
    pub http: Http,
    pub url: Url,
    pub auth: Auth,
}

#[derive(Default)]
pub struct Query {
    pub sql: String,
    pub database: String,
    pub params: Vec<(String, String)>,
    pub settings: Vec<(&'static str, String)>,
    pub read_only: bool,
    pub query_id: String,
}

impl Query {
    pub fn new(sql: impl Into<String>, database: &str) -> Self {
        Query { sql: sql.into(), database: database.to_string(), ..Default::default() }
    }

    pub fn param(mut self, name: &str, value: &str) -> Self {
        self.params.push((name.to_string(), value.to_string()));
        self
    }

    pub fn read_only(mut self) -> Self {
        self.read_only = true;
        self
    }
}

impl Client {
    pub async fn send(&self, q: &Query) -> Result<Response, AppError> {
        let mut url = self.url.clone();
        {
            let mut p = url.query_pairs_mut();
            p.append_pair("default_format", FORMAT);
            if !q.database.is_empty() {
                p.append_pair("database", &q.database);
            }
            if !q.query_id.is_empty() {
                p.append_pair("query_id", &q.query_id);
            }
            if q.read_only {
                p.append_pair("readonly", "1");
                // Si NodiDB deja de leer (cancelar, límite de filas), el servidor para la consulta.
                p.append_pair("cancel_http_readonly_queries_on_client_close", "1");
            }
            // Enteros de 64 bits y decimales como texto (sin perder precisión); errores a mitad como texto plano.
            p.append_pair("output_format_json_quote_64bit_integers", "1");
            p.append_pair("output_format_json_quote_decimals", "1");
            p.append_pair("output_format_decimal_trailing_zeros", "1");
            p.append_pair("http_write_exception_in_output_format", "0");
            for (k, v) in &q.settings {
                p.append_pair(k, v);
            }
            for (k, v) in &q.params {
                p.append_pair(&format!("param_{k}"), &param_text(v));
            }
        }
        let mut req = self.http.client().post(url).body(q.sql.clone());
        req = match &self.auth {
            Auth::Password { user, password } => req.header("X-ClickHouse-User", user).header("X-ClickHouse-Key", password),
            Auth::Token(t) => req.bearer_auth(t),
        };
        let resp = req.send().await.map_err(http_error)?;
        if resp.status().is_success() && !resp.headers().contains_key("X-ClickHouse-Exception-Code") {
            return Ok(resp);
        }
        let text = resp.text().await.unwrap_or_default();
        Err(server_error(&text))
    }

    /// Todas las filas de una consulta pequeña (catálogo): (columnas, filas).
    pub async fn fetch(&self, q: &Query) -> Result<Vec<Vec<Value>>, AppError> {
        let mut r = Reader::new(self.send(q).await?);
        r.header().await?;
        let mut rows = Vec::new();
        while let Some(row) = r.row().await? {
            rows.push(row);
        }
        Ok(rows)
    }
}

/// El servidor lee cada parámetro como texto escapado (TSV): `\\`, tabuladores y saltos de línea van con `\\`.
fn param_text(value: &str) -> String {
    let mut out = String::with_capacity(value.len());
    for c in value.chars() {
        match c {
            '\\' => out.push_str("\\\\"),
            '\t' => out.push_str("\\t"),
            '\n' => out.push_str("\\n"),
            '\r' => out.push_str("\\r"),
            other => out.push(other),
        }
    }
    out
}

/// Lee la respuesta línea a línea: nombres, tipos y luego una fila JSON por línea.
pub struct Reader {
    resp: Response,
    buf: Vec<u8>,
    done: bool,
    pub names: Vec<String>,
    pub types: Vec<String>,
}

impl Reader {
    pub fn new(resp: Response) -> Self {
        Reader { resp, buf: Vec::new(), done: false, names: Vec::new(), types: Vec::new() }
    }

    pub fn headers(&self) -> &HeaderMap {
        self.resp.headers()
    }

    async fn line(&mut self) -> Result<Option<String>, AppError> {
        loop {
            if let Some(i) = self.buf.iter().position(|b| *b == b'\n') {
                let line: Vec<u8> = self.buf.drain(..=i).collect();
                return Ok(Some(String::from_utf8_lossy(&line[..line.len() - 1]).into_owned()));
            }
            if self.done {
                if self.buf.is_empty() {
                    return Ok(None);
                }
                return Ok(Some(String::from_utf8_lossy(&std::mem::take(&mut self.buf)).into_owned()));
            }
            match self.resp.chunk().await.map_err(http_error)? {
                Some(chunk) => self.buf.extend_from_slice(&chunk),
                None => self.done = true,
            }
        }
    }

    /// Una línea JSON. Lo que no es JSON es el error que el servidor escribe a mitad (`__exception__` + texto).
    async fn json_line(&mut self) -> Result<Option<Vec<Value>>, AppError> {
        let Some(line) = self.line().await? else { return Ok(None) };
        match serde_json::from_str::<Vec<Value>>(&line) {
            Ok(v) => Ok(Some(v)),
            Err(_) => {
                let mut text = line;
                while let Some(more) = self.line().await? {
                    text.push('\n');
                    text.push_str(&more);
                }
                Err(server_error(text.trim_start_matches("__exception__").trim()))
            }
        }
    }

    /// Lee nombres y tipos. `false` si la sentencia no devuelve filas (respuesta vacía).
    pub async fn header(&mut self) -> Result<bool, AppError> {
        let Some(names) = self.json_line().await? else { return Ok(false) };
        let types = self.json_line().await?.unwrap_or_default();
        let text = |v: Vec<Value>| v.into_iter().map(|x| x.as_str().unwrap_or_default().to_string()).collect();
        self.names = text(names);
        self.types = text(types);
        Ok(true)
    }

    pub async fn row(&mut self) -> Result<Option<Vec<Value>>, AppError> {
        self.json_line().await
    }
}
