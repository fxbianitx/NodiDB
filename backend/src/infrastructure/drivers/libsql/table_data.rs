//! Visor de tabla sobre libSQL: filtros como parámetros (`?`), identificadores citados. La condición libre
//! (`raw_where`) no puede colar otra sentencia (el servidor ejecuta una sola) y en solo lectura pasa por `describe`.

use std::time::Instant;

use super::catalog;
use super::client::Client;
use super::run::{columns as result_columns, convert, ensure_read_only};
use super::values::{ident, literal};
use crate::modules::explorer::dtos::{ColumnInfo, TableKind};
use crate::modules::query::cells::Cells;
use crate::modules::query::dtos::{QueryResult, TableDataRequest, TableDataResponse, TableFilter};
use crate::modules::query::ordering::{order_clause, order_terms};
use crate::modules::query::totals::{count_sql, RowTotal};
use crate::modules::shared::errors::AppError;
use crate::modules::shared::i18n::t;

pub async fn table_data(c: &Client, req: &TableDataRequest, read_only: bool) -> Result<TableDataResponse, AppError> {
    let schema = if req.schema.is_empty() { "main" } else { &req.schema };
    let summary = catalog::table(c, schema, &req.table).await?;
    let columns = catalog::columns(c, schema, &req.table).await?;
    let from = format!("{}.{}", ident(schema), ident(&req.table));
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
    let baton = if read_only { ensure_read_only(c, None, &sql).await? } else { None };
    let mut cur = c.cursor(baton, &sql, &params).await?;
    let mut cells = Cells::shown();
    let (mut rows, mut first) = (Vec::new(), None);
    while let Some(row) = cur.row().await? {
        if first.is_none() {
            first = Some(row.clone());
        }
        rows.push(convert(&row, &mut cells));
    }
    let cols = result_columns(&cur, first.as_ref());
    let baton = cur.finish().await?;
    c.close(baton).await;
    let duration_ms = started.elapsed().as_millis() as u64;
    Ok(TableDataResponse {
        result: QueryResult { columns: cols, rows, rows_affected: None, duration_ms, truncated: false, statement: shown, messages: Vec::new() },
        export_statement: full,
    })
}

pub async fn table_count(c: &Client, req: &TableDataRequest, cap: Option<i64>, read_only: bool) -> Result<RowTotal, AppError> {
    let schema = if req.schema.is_empty() { "main" } else { &req.schema };
    let columns = catalog::columns(c, schema, &req.table).await?;
    let (where_sql, _, params) = build_where(req, &columns)?;
    let sql = count_sql(&format!("{}.{}{where_sql}", ident(schema), ident(&req.table)), cap);
    if read_only {
        let baton = ensure_read_only(c, None, &sql).await?;
        c.close(baton).await;
    }
    let refs: Vec<&str> = params.iter().map(String::as_str).collect();
    let r = c.fetch(&sql, &refs).await?;
    Ok(RowTotal::counted(r.first().and_then(|r| r[0]["value"].as_str().and_then(|s| s.parse().ok())).unwrap_or(0), cap))
}

fn find<'a>(columns: &'a [ColumnInfo], name: &str) -> Result<&'a ColumnInfo, AppError> {
    columns.iter().find(|c| c.name == name).ok_or_else(|| AppError::new(format!("no such column: {name}")).with_code("SQLITE_UNKNOWN"))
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
        // En SQLite LIKE ya ignora mayúsculas (ASCII); no existe ILIKE.
        "LIKE" | "ILIKE" => {
            let (p, v) = bind(&f.value);
            (format!("{q} LIKE {p}"), format!("{q} LIKE {v}"))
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
