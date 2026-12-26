//! Excel (.xlsx) en modo de memoria constante: cada fila se escribe a un temporal en disco. Números y booleanos
//! como tales (también los DECIMAL, que llegan como texto); cabecera en negrita y fija. Si se pasa del máximo de
//! filas de una hoja (1 048 576), sigue en otra.

use rust_xlsxwriter::{Format, Workbook, Worksheet, XlsxError};
use serde_json::Value;

use super::{cell_text, FormatWriter};
use crate::modules::query::cells::{as_binary, binary_label};
use crate::modules::query::dtos::ColumnMeta;
use crate::modules::shared::errors::AppError;
use crate::modules::shared::i18n::{t, tr};

const MAX_ROWS: u32 = 1_048_576;
const MAX_COLS: usize = 16_384;
const MAX_CELL_CHARS: usize = 32_767;

pub struct Xlsx {
    path: String,
    book: Workbook,
    sheet: Option<Worksheet>,
    columns: Vec<ColumnMeta>,
    /// Columnas numéricas exactas (llegan como texto para no perder precisión).
    numeric: Vec<bool>,
    row: u32,
    sheets: u32,
    bold: Format,
}

fn xlsx_error(e: XlsxError) -> AppError {
    AppError::new(t!("export.couldntWriteTheExcelFile", e = e)).with_code("EXPORT")
}

fn is_numeric_type(t: &str) -> bool {
    let t = t.to_lowercase();
    ["numeric", "decimal", "money", "number"].iter().any(|k| t.contains(k))
}

impl Xlsx {
    pub fn new(path: &str) -> Self {
        Self {
            path: path.to_string(),
            book: Workbook::new(),
            sheet: None,
            columns: Vec::new(),
            numeric: Vec::new(),
            row: 0,
            sheets: 0,
            bold: Format::new().set_bold(),
        }
    }

    /// Hoja nueva con la cabecera; la anterior (si la hay) pasa al libro.
    fn new_sheet(&mut self) -> Result<(), AppError> {
        if let Some(done) = self.sheet.take() {
            self.book.push_worksheet(done);
        }
        self.sheets += 1;
        let mut sheet = self.book.new_worksheet_with_constant_memory().map_err(xlsx_error)?;
        sheet.set_name(tr!("export.sheetName", number = if self.sheets > 1 { format!(" {}", self.sheets) } else { String::new() })).map_err(xlsx_error)?;
        for (i, c) in self.columns.iter().enumerate() {
            sheet.write_string_with_format(0, i as u16, &c.name, &self.bold).map_err(xlsx_error)?;
        }
        sheet.set_freeze_panes(1, 0).map_err(xlsx_error)?;
        self.sheet = Some(sheet);
        self.row = 1;
        Ok(())
    }
}

impl FormatWriter for Xlsx {
    fn begin(&mut self, columns: &[ColumnMeta]) -> Result<(), AppError> {
        if columns.len() > MAX_COLS {
            return Err(AppError::new(t!("export.excelSupportsUpToColumnsThe", max = MAX_COLS, count = columns.len())).with_code("EXPORT"));
        }
        self.columns = columns.to_vec();
        self.numeric = columns.iter().map(|c| is_numeric_type(&c.data_type)).collect();
        self.new_sheet()
    }

    fn rows(&mut self, rows: &[Vec<Value>]) -> Result<(), AppError> {
        for values in rows {
            if self.row >= MAX_ROWS {
                self.new_sheet()?;
            }
            let row = self.row;
            let sheet = self.sheet.as_mut().expect("begin crea la hoja");
            for (i, v) in values.iter().enumerate() {
                let col = i as u16;
                // En una celda de Excel no cabe más: de un binario mayor se pone solo su tamaño.
                let too_long = as_binary(v).filter(|hex| hex.len() + 2 > MAX_CELL_CHARS).map(|hex| binary_label(hex.len() / 2));
                let written = match v {
                    _ if too_long.is_some() => sheet.write_string(row, col, too_long.unwrap_or_default()).map(|_| ()),
                    Value::Null => continue,
                    Value::Bool(b) => sheet.write_boolean(row, col, *b).map(|_| ()),
                    Value::Number(n) => match n.as_f64() {
                        Some(f) => sheet.write_number(row, col, f).map(|_| ()),
                        None => sheet.write_string(row, col, n.to_string()).map(|_| ()),
                    },
                    Value::String(s) => match (self.numeric.get(i).copied().unwrap_or(false), s.parse::<f64>()) {
                        (true, Ok(f)) if f.is_finite() => sheet.write_number(row, col, f).map(|_| ()),
                        _ => sheet.write_string(row, col, s).map(|_| ()),
                    },
                    other => sheet.write_string(row, col, cell_text(other)).map(|_| ()),
                };
                written.map_err(xlsx_error)?;
            }
            self.row += 1;
        }
        Ok(())
    }

    fn finish(mut self: Box<Self>) -> Result<(), AppError> {
        if let Some(sheet) = self.sheet.take() {
            self.book.push_worksheet(sheet);
        }
        self.book.save(&self.path).map_err(xlsx_error)
    }
}
