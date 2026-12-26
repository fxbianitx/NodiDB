//! JSON: lista de objetos, un objeto por fila, con las columnas en su orden.

use std::fs::File;
use std::io::{BufWriter, Write};

use serde_json::Value;

use super::{io_error, unique_names, FormatWriter};
use crate::modules::query::cells::plain;
use crate::modules::query::dtos::ColumnMeta;
use crate::modules::shared::errors::AppError;

pub struct Json {
    out: BufWriter<File>,
    keys: Vec<String>,
    first: bool,
}

impl Json {
    pub fn new(out: BufWriter<File>) -> Self {
        Self { out, keys: Vec::new(), first: true }
    }
}

impl FormatWriter for Json {
    fn begin(&mut self, columns: &[ColumnMeta]) -> Result<(), AppError> {
        self.keys = unique_names(columns).into_iter().map(|n| Value::String(n).to_string()).collect();
        self.out.write_all(b"[").map_err(io_error)
    }

    fn rows(&mut self, rows: &[Vec<Value>]) -> Result<(), AppError> {
        for row in rows {
            let fields: Vec<String> = self.keys.iter().zip(row).map(|(k, v)| format!("{k}: {}", plain(v))).collect();
            let sep = if self.first { "\n" } else { ",\n" };
            self.first = false;
            write!(self.out, "{sep}  {{{}}}", fields.join(", ")).map_err(io_error)?;
        }
        Ok(())
    }

    fn finish(mut self: Box<Self>) -> Result<(), AppError> {
        self.out.write_all(if self.first { b"]\n" } else { b"\n]\n" }).map_err(io_error)?;
        self.out.flush().map_err(io_error)
    }
}
