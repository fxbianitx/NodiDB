//! Sentencias INSERT, una por fila, citadas como las entiende el motor de origen.

use std::fs::File;
use std::io::{BufWriter, Write};
use std::sync::Arc;

use serde_json::Value;

use super::{io_error, FormatWriter};
use crate::modules::query::cells::as_binary;
use crate::modules::query::dtos::ColumnMeta;
use crate::modules::shared::errors::AppError;
use crate::modules::shared::ports::DbSession;
use crate::modules::shared::i18n::tr;

pub struct Inserts {
    out: BufWriter<File>,
    /// Sabe citar nombres y textos según el motor.
    session: Arc<dyn DbSession>,
    table: Vec<String>,
    head: String,
    types: Vec<String>,
}

impl Inserts {
    pub fn new(out: BufWriter<File>, table: &[String], session: Arc<dyn DbSession>) -> Self {
        let table = if table.is_empty() { vec![tr!("export.tableName").into()] } else { table.to_vec() };
        Self { out, session, table, head: String::new(), types: Vec::new() }
    }

    fn value(&self, v: &Value, data_type: &str) -> String {
        if let Some(hex) = as_binary(v) {
            return self.session.quote_binary(hex);
        }
        match v {
            Value::Null => "NULL".into(),
            Value::Bool(b) => self.session.quote_bool(*b).into(),
            Value::Number(n) => n.to_string(),
            Value::String(s) => self.session.quote_text(s, data_type),
            nested => self.session.quote_nested(nested, data_type),
        }
    }
}

impl FormatWriter for Inserts {
    fn begin(&mut self, columns: &[ColumnMeta]) -> Result<(), AppError> {
        let table: Vec<String> = self.table.iter().map(|p| self.session.quote_ident(p)).collect();
        let cols: Vec<String> = columns.iter().map(|c| self.session.quote_ident(&c.name)).collect();
        self.head = format!("INSERT INTO {} ({}) VALUES", table.join("."), cols.join(", "));
        self.types = columns.iter().map(|c| c.data_type.clone()).collect();
        Ok(())
    }

    fn rows(&mut self, rows: &[Vec<Value>]) -> Result<(), AppError> {
        for row in rows {
            let values: Vec<String> = row.iter().zip(&self.types).map(|(v, t)| self.value(v, t)).collect();
            writeln!(self.out, "{} ({});", self.head, values.join(", ")).map_err(io_error)?;
        }
        Ok(())
    }

    fn finish(mut self: Box<Self>) -> Result<(), AppError> {
        self.out.flush().map_err(io_error)
    }
}
