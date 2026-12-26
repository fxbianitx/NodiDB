//! CSV (RFC 4180) y TSV: comillas solo cuando hacen falta.

use std::fs::File;
use std::io::{BufWriter, Write};

use serde_json::Value;

use super::{cell_text, io_error, FormatWriter};
use crate::modules::query::dtos::ColumnMeta;
use crate::modules::shared::errors::AppError;

pub struct Delimited {
    out: BufWriter<File>,
    sep: u8,
    header: bool,
}

impl Delimited {
    pub fn new(out: BufWriter<File>, sep: u8, header: bool) -> Self {
        Self { out, sep, header }
    }

    fn field(&self, text: &str) -> String {
        let needs = text.bytes().any(|b| b == self.sep || b == b'"' || b == b'\n' || b == b'\r');
        if needs {
            format!("\"{}\"", text.replace('"', "\"\""))
        } else {
            text.to_string()
        }
    }

    fn line<'a>(&mut self, cells: impl Iterator<Item = String>) -> Result<(), AppError> {
        let sep = (self.sep as char).to_string();
        let line: Vec<String> = cells.map(|c| self.field(&c)).collect();
        self.out.write_all(line.join(&sep).as_bytes()).map_err(io_error)?;
        self.out.write_all(b"\r\n").map_err(io_error)
    }
}

impl FormatWriter for Delimited {
    fn begin(&mut self, columns: &[ColumnMeta]) -> Result<(), AppError> {
        if self.header {
            self.line(columns.iter().map(|c| c.name.clone()))?;
        }
        Ok(())
    }

    fn rows(&mut self, rows: &[Vec<Value>]) -> Result<(), AppError> {
        for row in rows {
            self.line(row.iter().map(cell_text))?;
        }
        Ok(())
    }

    fn finish(mut self: Box<Self>) -> Result<(), AppError> {
        self.out.flush().map_err(io_error)
    }
}
