//! Visor de tabla sobre DuckDB: filtros como parámetros (`?`), identificadores citados. La condición libre
//! (`raw_where`) también pasa por `prepare_one`: no puede colar una segunda sentencia.

use std::time::Instant;

use ::duckdb::{params_from_iter, Connection};

use super::catalog;
use super::errors::duckdb_error;
use super::guard::prepare_one;
use super::run::read_rows;
use super::values::{ident, literal};
use crate::modules::explorer::dtos::{ColumnInfo, TableKind};
use crate::modules::query::dtos::{QueryResult, TableDataRequest, TableDataResponse, TableFilter};
use crate::modules::query::ordering::{order_clause, order_terms};
use crate::modules::query::totals::{count_sql, RowTotal};
use crate::modules::shared::errors::AppError;
use crate::modules::shared::i18n::t;

pub fn table_data(c: &Connection, req: &TableDataRequest) -> Result<TableDataResponse, AppError> {
    let summary = catalog::table(c, &req.schema, &req.table)?;
    let columns = catalog::columns(c, &req.schema, &req.table)?;
    let from = format!("{}.{}", ident(&req.schema), ident(&req.table));
    let (where_sql, shown_where, params) = build_where(req, &columns)?;
    if let Some(o) = &req.order_by {
        find(&columns, &o.column)?;
    }
    // Clave primaria por defecto y como desempate; sin clave, `rowid` (las vistas no lo tienen).
    let fallback = (summary.kind == TableKind::Table).then_some("rowid");
    let order = order_clause(&order_terms(req.order_by.as_ref(), &columns, fallback), ident);
    let page = format!(" LIMIT {} OFFSET {}", req.limit, req.offset);
    let sql = format!("SELECT * FROM {from}{where_sql}{order}{page}");
    let full = format!("SELECT *\nFROM {from}{}{order}", shown_where.replace(" WHERE ", "\nWHERE ")).replace(" ORDER BY ", "\nORDER BY ");
    let shown = format!("{full}{page}");

    let started = Instant::now();
    let mut stmt = prepare_one(c, &sql)?;
    let (cols, rows, _) = read_rows(&mut stmt, params_from_iter(params.iter()), req.limit, 0)?;
    let duration_ms = started.elapsed().as_millis() as u64;

    Ok(TableDataResponse {
        result: QueryResult { columns: cols, rows, rows_affected: None, duration_ms, truncated: false, statement: shown, messages: Vec::new() },
        export_statement: full,
    })
}

/// El archivo es local: se cuentan todas, sin tope (el tiempo sí lo tiene).
pub fn table_count(c: &Connection, req: &TableDataRequest) -> Result<RowTotal, AppError> {
    let columns = catalog::columns(c, &req.schema, &req.table)?;
    let (where_sql, _, params) = build_where(req, &columns)?;
    let sql = count_sql(&format!("{}.{}{where_sql}", ident(&req.schema), ident(&req.table)), None);
    let n = prepare_one(c, &sql)?.query_row(params_from_iter(params.iter()), |r| r.get(0)).map_err(duckdb_error)?;
    Ok(RowTotal::exact(n))
}

fn find<'a>(columns: &'a [ColumnInfo], name: &str) -> Result<&'a ColumnInfo, AppError> {
    columns
        .iter()
        .find(|c| c.name == name)
        .ok_or_else(|| AppError::new(format!("Binder Error: Referenced column \"{name}\" not found")).with_code("DUCKDB_BINDER"))
}

/// (SQL con `?`, SQL para mostrar con los valores, parámetros).
fn build_where(req: &TableDataRequest, columns: &[ColumnInfo]) -> Result<(String, String, Vec<String>), AppError> {
    if let Some(raw) = req.raw_where.as_deref().map(str::trim).filter(|s| !s.is_empty()) {
        let clause = format!(" WHERE ({raw})");
        return Ok((clause.clone(), clause, Vec::new()));
    }
    let mut params = Vec::new();
    let (mut sql, mut shown) = (Vec::new(), Vec::new());
    for f in &req.filters {
        let (s, v) = condition(f, find(columns, &f.column)?, &mut params)?;
        sql.push(s);
        shown.push(v);
    }
    if sql.is_empty() {
        return Ok((String::new(), String::new(), params));
    }
    Ok((format!(" WHERE {}", sql.join(" AND ")), format!(" WHERE {}", shown.join(" AND ")), params))
}

fn condition(f: &TableFilter, col: &ColumnInfo, params: &mut Vec<String>) -> Result<(String, String), AppError> {
    let q = ident(&col.name);
    let mut bind = |value: &str| {
        params.push(value.to_string());
        ("?".to_string(), literal(value))
    };
    Ok(match f.operator.as_str() {
        op @ ("=" | "<>" | ">" | "<" | ">=" | "<=") => {
            let (p, v) = bind(&f.value);
            (format!("{q} {op} {p}"), format!("{q} {op} {v}"))
        }
        // Como texto, para poder buscar también en columnas numéricas o de fecha.
        op @ ("LIKE" | "ILIKE") => {
            let (p, v) = bind(&f.value);
            (format!("CAST({q} AS VARCHAR) {op} {p}"), format!("CAST({q} AS VARCHAR) {op} {v}"))
        }
        op @ ("IN" | "NOT IN") => {
            let items: Vec<(String, String)> = f.value.split(',').map(str::trim).filter(|s| !s.is_empty()).map(&mut bind).collect();
            if items.is_empty() {
                return Err(AppError::new(t!("driver.theFilterOnNeedsAtLeast", op = op, name = col.name)).with_code("VALIDATION"));
            }
            let (ps, vs): (Vec<_>, Vec<_>) = items.into_iter().unzip();
            (format!("{q} {op} ({})", ps.join(", ")), format!("{q} {op} ({})", vs.join(", ")))
        }
        op @ ("IS NULL" | "IS NOT NULL") => (format!("{q} {op}"), format!("{q} {op}")),
        "BETWEEN" => {
            let (p1, v1) = bind(&f.value);
            let (p2, v2) = bind(f.value2.as_deref().unwrap_or(""));
            (format!("{q} BETWEEN {p1} AND {p2}"), format!("{q} BETWEEN {v1} AND {v2}"))
        }
        other => return Err(AppError::new(t!("driver.unsupportedFilterOperator", other = other)).with_code("VALIDATION")),
    })
}
