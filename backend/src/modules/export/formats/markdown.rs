//! Tabla Markdown (para pegar en documentación o incidencias).

use std::fs::File;
use std::io::{BufWriter, Write};

use serde_json::Value;

use super::{cell_text, io_error, FormatWriter};
use crate::modules::query::dtos::ColumnMeta;
use crate::modules::shared::errors::AppError;

pub struct Markdown {
    out: BufWriter<File>,
}

impl Markdown {
    pub fn new(out: BufWriter<File>) -> Self {
        Self { out }
    }

    fn line(&mut self, cells: impl Iterator<Item = String>) -> Result<(), AppError> {
        let cells: Vec<String> = cells.map(|c| c.replace('|', "\\|").replace(['\r', '\n'], " ")).collect();
        writeln!(self.out, "| {} |", cells.join(" | ")).map_err(io_error)
    }
}

impl FormatWriter for Markdown {
    fn begin(&mut self, columns: &[ColumnMeta]) -> Result<(), AppError> {
        self.line(columns.iter().map(|c| c.name.clone()))?;
        self.line(columns.iter().map(|_| "---".to_string()))
    }

    fn rows(&mut self, rows: &[Vec<Value>]) -> Result<(), AppError> {
        for row in rows {
            self.line(row.iter().map(|v| if v.is_null() { "NULL".into() } else { cell_text(v) }))?;
        }
        Ok(())
    }

    fn finish(mut self: Box<Self>) -> Result<(), AppError> {
        self.out.flush().map_err(io_error)
    }
}
