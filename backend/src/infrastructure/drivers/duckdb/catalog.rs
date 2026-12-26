//! Explorador sobre las funciones de catálogo de DuckDB (`duckdb_tables()`, `duckdb_columns()`…), siempre de
//! la base abierta (`current_database()`). Los nombres van como parámetros, nunca pegados al SQL.

use ::duckdb::{params_from_iter, Connection, Row};

use super::errors::missing_table;
use super::errors::duckdb_error;
use super::guard::prepare_one;
use crate::modules::explorer::dtos::{
    ColumnInfo, ForeignKeyRef, FunctionSummary, IndexInfo, RelationInfo, SchemaInfo, TableKind, TableSummary,
};
use crate::modules::shared::errors::AppError;

type R<T> = Result<T, AppError>;

/// Ejecuta una consulta de catálogo y convierte cada fila con `f`.
fn rows<T>(c: &Connection, sql: &str, args: &[&str], f: impl FnMut(&Row<'_>) -> ::duckdb::Result<T>) -> R<Vec<T>> {
    let mut stmt = prepare_one(c, sql)?;
    let mapped = stmt.query_map(params_from_iter(args.iter()), f).map_err(duckdb_error)?;
    mapped.collect::<Result<_, _>>().map_err(duckdb_error)
}

pub fn database_name(c: &Connection) -> R<String> {
    c.query_row("SELECT current_database()", [], |r| r.get(0)).map_err(duckdb_error)
}

pub fn schemas(c: &Connection) -> R<Vec<SchemaInfo>> {
    rows(
        c,
        "SELECT schema_name FROM duckdb_schemas()
          WHERE database_name = current_database() AND schema_name NOT IN ('information_schema', 'pg_catalog')
          ORDER BY schema_name",
        &[],
        |r| Ok(SchemaInfo { name: r.get(0)? }),
    )
}

pub fn tables(c: &Connection, schema: &str, only: Option<&str>) -> R<Vec<TableSummary>> {
    let list = rows(
        c,
        "SELECT table_name, 'table', estimated_size, comment FROM duckdb_tables()
          WHERE database_name = current_database() AND schema_name = ?1
         UNION ALL
         SELECT view_name, 'view', 0, comment FROM duckdb_views()
          WHERE database_name = current_database() AND schema_name = ?1 AND NOT internal
         ORDER BY 1",
        &[schema],
        |r| {
            let kind: String = r.get(1)?;
            Ok(TableSummary {
                schema: schema.to_string(),
                name: r.get(0)?,
                kind: if kind == "view" { TableKind::View } else { TableKind::Table },
                estimated_rows: r.get::<_, Option<i64>>(2)?.unwrap_or(0),
                size_bytes: 0,
                comment: r.get::<_, Option<String>>(3)?.filter(|s| !s.is_empty()),
            })
        },
    )?;
    Ok(list.into_iter().filter(|t| only.map(|o| o == t.name).unwrap_or(true)).collect())
}

pub fn table(c: &Connection, schema: &str, name: &str) -> R<TableSummary> {
    tables(c, schema, Some(name))?
        .into_iter()
        .next()
        .ok_or_else(|| missing_table(name))
}

/// (nombre, tipo, columna) de las restricciones PRIMARY KEY y UNIQUE, una fila por columna.
fn key_constraints(c: &Connection, schema: &str, table: &str) -> R<Vec<(String, String, String)>> {
    rows(
        c,
        "SELECT constraint_name, constraint_type, unnest(constraint_column_names) FROM duckdb_constraints()
          WHERE database_name = current_database() AND schema_name = ?1 AND table_name = ?2
            AND constraint_type IN ('PRIMARY KEY', 'UNIQUE')",
        &[schema, table],
        |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?)),
    )
}

/// Claves foráneas que salen de `table` (`incoming` = false) o que apuntan a ella (true).
pub fn relations(c: &Connection, schema: &str, table: &str, incoming: bool) -> R<Vec<RelationInfo>> {
    let filter = if incoming { "referenced_table = ?2" } else { "table_name = ?2" };
    let sql = format!(
        "SELECT table_name, unnest(constraint_column_names), referenced_table, unnest(referenced_column_names), constraint_name
           FROM duckdb_constraints()
          WHERE database_name = current_database() AND schema_name = ?1 AND constraint_type = 'FOREIGN KEY' AND {filter}"
    );
    rows(c, &sql, &[schema, table], |r| {
        Ok(RelationInfo {
            from_table: format!("{schema}.{}", r.get::<_, String>(0)?),
            from_column: r.get(1)?,
            to_table: format!("{schema}.{}", r.get::<_, String>(2)?),
            to_column: r.get(3)?,
            constraint_name: r.get(4)?,
        })
    })
}

pub fn columns(c: &Connection, schema: &str, table: &str) -> R<Vec<ColumnInfo>> {
    let pk: Vec<String> =
        key_constraints(c, schema, table)?.into_iter().filter(|k| k.1 == "PRIMARY KEY").map(|k| k.2).collect();
    let fks = relations(c, schema, table, false)?;
    let mut cols = rows(
        c,
        "SELECT column_name, data_type, is_nullable, column_default, comment FROM duckdb_columns()
          WHERE database_name = current_database() AND schema_name = ?1 AND table_name = ?2
          ORDER BY column_index",
        &[schema, table],
        |r| {
            Ok(ColumnInfo {
                name: r.get(0)?,
                data_type: r.get::<_, String>(1)?.to_lowercase(),
                nullable: r.get(2)?,
                default_value: r.get(3)?,
                is_primary_key: false,
                foreign_key: None,
                comment: r.get::<_, Option<String>>(4)?.filter(|s| !s.is_empty()),
            })
        },
    )?;
    for col in &mut cols {
        col.is_primary_key = pk.contains(&col.name);
        col.foreign_key = fks.iter().find(|f| f.from_column == col.name).map(|f| ForeignKeyRef {
            schema: schema.to_string(),
            table: f.to_table.rsplit_once('.').map(|(_, t)| t.to_string()).unwrap_or_default(),
            column: f.to_column.clone(),
        });
    }
    Ok(cols)
}

/// Índices: los de PRIMARY KEY / UNIQUE (DuckDB no los lista en `duckdb_indexes()`) y los creados con CREATE INDEX.
pub fn indexes(c: &Connection, schema: &str, table: &str) -> R<Vec<IndexInfo>> {
    let mut out: Vec<IndexInfo> = Vec::new();
    for (name, kind, column) in key_constraints(c, schema, table)? {
        match out.iter_mut().find(|i| i.name == name) {
            Some(i) => i.columns.push(column),
            None => out.push(IndexInfo { name, columns: vec![column], is_unique: true, is_primary: kind == "PRIMARY KEY", method: "art".into() }),
        }
    }
    out.sort_by_key(|i| !i.is_primary);
    out.extend(rows(
        c,
        "SELECT index_name, is_unique, is_primary, CAST(expressions AS VARCHAR) FROM duckdb_indexes()
          WHERE database_name = current_database() AND schema_name = ?1 AND table_name = ?2 ORDER BY index_name",
        &[schema, table],
        |r| {
            let exprs: Option<String> = r.get(3)?;
            Ok(IndexInfo { name: r.get(0)?, columns: list_items(&exprs.unwrap_or_default()), is_unique: r.get(1)?, is_primary: r.get(2)?, method: "art".into() })
        },
    )?);
    Ok(out)
}

/// `[a, "b c"]` → `a`, `b c`.
fn list_items(s: &str) -> Vec<String> {
    let inner = s.trim().trim_start_matches('[').trim_end_matches(']');
    inner.split(", ").map(|p| p.trim().trim_matches(|c| c == '"' || c == '\'').to_string()).filter(|p| !p.is_empty()).collect()
}

/// Macros y funciones creadas por el usuario (las del sistema son `internal`).
pub fn functions(c: &Connection, schema: &str) -> R<Vec<FunctionSummary>> {
    rows(
        c,
        "SELECT DISTINCT function_name, coalesce(return_type, ''), CAST(parameters AS VARCHAR) FROM duckdb_functions()
          WHERE database_name = current_database() AND schema_name = ?1 AND NOT internal ORDER BY 1",
        &[schema],
        |r| {
            let params: Option<String> = r.get(2)?;
            Ok(FunctionSummary {
                schema: schema.to_string(),
                name: r.get(0)?,
                return_type: r.get::<_, String>(1)?.to_lowercase(),
                arguments: list_items(&params.unwrap_or_default()).join(", "),
            })
        },
    )
}

/// SQL guardado por DuckDB: tabla o vista y sus índices.
pub fn ddl(c: &Connection, schema: &str, table: &str) -> R<String> {
    let parts: Vec<String> = rows(
        c,
        "SELECT sql FROM (
           SELECT 0 AS o, sql FROM duckdb_tables() WHERE database_name = current_database() AND schema_name = ?1 AND table_name = ?2
           UNION ALL SELECT 0, sql FROM duckdb_views() WHERE database_name = current_database() AND schema_name = ?1 AND view_name = ?2
           UNION ALL SELECT 1, sql FROM duckdb_indexes() WHERE database_name = current_database() AND schema_name = ?1 AND table_name = ?2
         ) WHERE sql IS NOT NULL ORDER BY o",
        &[schema, table],
        |r| r.get(0),
    )?;
    if parts.is_empty() {
        return Err(missing_table(table));
    }
    Ok(parts.iter().map(|p| format!("{};", p.trim().trim_end_matches(';'))).collect::<Vec<_>>().join("\n\n"))
}
