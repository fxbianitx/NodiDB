//! Explorador sobre las tablas de sistema de Firebird (`RDB$…`), siempre en transacción de solo lectura.
//! Firebird 5 no tiene esquemas: se muestra uno solo con el nombre de la base. Los nombres van como parámetros.

use rsfbclient::prelude::*;
use rsfbclient::{Row, SqlType};

use super::errors;
use super::errors::fb_error;
use super::run::{in_tx, Conn};
use super::values::{catalog_type, FieldType};
use crate::modules::explorer::dtos::{ColumnInfo, ForeignKeyRef, IndexInfo, RelationInfo, TableKind, TableSummary};
use crate::modules::shared::errors::AppError;

pub type R<T> = Result<T, AppError>;

/// Ejecuta una consulta de catálogo con el nombre de la tabla (o nada) como parámetro.
pub fn rows(c: &mut Conn, sql: &str, name: Option<&str>) -> R<Vec<Row>> {
    let params: Vec<SqlType> = name.map(|n| SqlType::Text(n.to_string())).into_iter().collect();
    in_tx(c, true, sql, |tr| tr.query::<_, Row>(sql, params).map_err(fb_error))
}

/// Texto de la columna `i` (vacío si es NULL), sin los espacios de relleno de los CHAR del catálogo.
pub fn text(r: &Row, i: usize) -> String {
    r.get::<Option<String>>(i).ok().flatten().map(|s| s.trim().to_string()).unwrap_or_default()
}

pub fn opt_text(r: &Row, i: usize) -> Option<String> {
    Some(text(r, i)).filter(|s| !s.is_empty())
}

pub fn num(r: &Row, i: usize) -> i64 {
    r.get::<Option<i64>>(i).ok().flatten().unwrap_or(0)
}

fn not_found(table: &str) -> AppError {
    AppError::from_db(errors::db_message(&format!("Table unknown\n{table}"), "42S02"))
}

pub fn tables(c: &mut Conn, schema: &str, only: Option<&str>) -> R<Vec<TableSummary>> {
    let filter = if only.is_some() { "AND r.RDB$RELATION_NAME = ?" } else { "" };
    let sql = format!(
        "SELECT TRIM(r.RDB$RELATION_NAME), COALESCE(r.RDB$RELATION_TYPE, 0), r.RDB$DESCRIPTION FROM RDB$RELATIONS r
          WHERE COALESCE(r.RDB$SYSTEM_FLAG, 0) = 0 {filter} ORDER BY 1"
    );
    Ok(rows(c, &sql, only)?
        .iter()
        .map(|r| TableSummary {
            schema: schema.to_string(),
            name: text(r, 0),
            kind: if num(r, 1) == 1 { TableKind::View } else { TableKind::Table },
            estimated_rows: 0,
            size_bytes: 0,
            comment: opt_text(r, 2),
        })
        .collect())
}

pub fn table(c: &mut Conn, schema: &str, name: &str) -> R<TableSummary> {
    tables(c, schema, Some(name))?.into_iter().next().ok_or_else(|| not_found(name))
}

/// (restricción, tipo, columna) de PRIMARY KEY y UNIQUE, una fila por columna.
fn key_constraints(c: &mut Conn, table: &str) -> R<Vec<(String, String, String)>> {
    let sql = "SELECT TRIM(rc.RDB$CONSTRAINT_NAME), TRIM(rc.RDB$CONSTRAINT_TYPE), TRIM(s.RDB$FIELD_NAME)
                 FROM RDB$RELATION_CONSTRAINTS rc JOIN RDB$INDEX_SEGMENTS s ON s.RDB$INDEX_NAME = rc.RDB$INDEX_NAME
                WHERE rc.RDB$RELATION_NAME = ? AND rc.RDB$CONSTRAINT_TYPE IN ('PRIMARY KEY', 'UNIQUE')
                ORDER BY rc.RDB$CONSTRAINT_NAME, s.RDB$FIELD_POSITION";
    Ok(rows(c, sql, Some(table))?.iter().map(|r| (text(r, 0), text(r, 1), text(r, 2))).collect())
}

/// Claves foráneas que salen de `table` (`incoming` = false) o que apuntan a ella (true).
pub fn relations(c: &mut Conn, schema: &str, table: &str, incoming: bool) -> R<Vec<RelationInfo>> {
    let side = if incoming { "pk" } else { "rc" };
    let sql = format!(
        "SELECT TRIM(rc.RDB$RELATION_NAME), TRIM(s.RDB$FIELD_NAME), TRIM(pk.RDB$RELATION_NAME), TRIM(ps.RDB$FIELD_NAME), TRIM(rc.RDB$CONSTRAINT_NAME)
           FROM RDB$RELATION_CONSTRAINTS rc
           JOIN RDB$REF_CONSTRAINTS ref ON ref.RDB$CONSTRAINT_NAME = rc.RDB$CONSTRAINT_NAME
           JOIN RDB$RELATION_CONSTRAINTS pk ON pk.RDB$CONSTRAINT_NAME = ref.RDB$CONST_NAME_UQ
           JOIN RDB$INDEX_SEGMENTS s ON s.RDB$INDEX_NAME = rc.RDB$INDEX_NAME
           JOIN RDB$INDEX_SEGMENTS ps ON ps.RDB$INDEX_NAME = pk.RDB$INDEX_NAME AND ps.RDB$FIELD_POSITION = s.RDB$FIELD_POSITION
          WHERE rc.RDB$CONSTRAINT_TYPE = 'FOREIGN KEY' AND {side}.RDB$RELATION_NAME = ?
          ORDER BY rc.RDB$CONSTRAINT_NAME, s.RDB$FIELD_POSITION"
    );
    Ok(rows(c, &sql, Some(table))?
        .iter()
        .map(|r| RelationInfo {
            from_table: format!("{schema}.{}", text(r, 0)),
            from_column: text(r, 1),
            to_table: format!("{schema}.{}", text(r, 2)),
            to_column: text(r, 3),
            constraint_name: text(r, 4),
        })
        .collect())
}

pub fn columns(c: &mut Conn, schema: &str, table: &str) -> R<Vec<ColumnInfo>> {
    let pk: Vec<String> = key_constraints(c, table)?.into_iter().filter(|k| k.1 == "PRIMARY KEY").map(|k| k.2).collect();
    let fks = relations(c, schema, table, false)?;
    let sql = "SELECT TRIM(rf.RDB$FIELD_NAME), f.RDB$FIELD_TYPE, COALESCE(f.RDB$FIELD_SUB_TYPE, 0), f.RDB$FIELD_LENGTH,
                      f.RDB$CHARACTER_LENGTH, f.RDB$FIELD_PRECISION, COALESCE(f.RDB$FIELD_SCALE, 0),
                      COALESCE(rf.RDB$NULL_FLAG, f.RDB$NULL_FLAG, 0), COALESCE(rf.RDB$DEFAULT_SOURCE, f.RDB$DEFAULT_SOURCE),
                      rf.RDB$DESCRIPTION, f.RDB$COMPUTED_SOURCE, rf.RDB$IDENTITY_TYPE
                 FROM RDB$RELATION_FIELDS rf JOIN RDB$FIELDS f ON f.RDB$FIELD_NAME = rf.RDB$FIELD_SOURCE
                WHERE rf.RDB$RELATION_NAME = ? ORDER BY rf.RDB$FIELD_POSITION";
    let list = rows(c, sql, Some(table))?;
    if list.is_empty() {
        return Err(not_found(table));
    }
    Ok(list
        .iter()
        .map(|r| {
            let name = text(r, 0);
            let ft = FieldType {
                field_type: num(r, 1) as i16,
                sub_type: num(r, 2) as i16,
                length: num(r, 3) as i16,
                char_length: r.get::<Option<i64>>(4).ok().flatten().map(|v| v as i16),
                precision: r.get::<Option<i64>>(5).ok().flatten().map(|v| v as i16),
                scale: num(r, 6) as i16,
            };
            let default_value = opt_text(r, 10).map(|s| format!("COMPUTED BY {s}")).or_else(|| match r.get::<Option<i64>>(11).ok().flatten() {
                Some(0) => Some("GENERATED ALWAYS AS IDENTITY".into()),
                Some(_) => Some("GENERATED BY DEFAULT AS IDENTITY".into()),
                None => opt_text(r, 8).map(|d| d.strip_prefix("DEFAULT ").or(d.strip_prefix("default ")).unwrap_or(&d).trim().to_string()),
            });
            ColumnInfo {
                is_primary_key: pk.contains(&name),
                foreign_key: fks.iter().find(|f| f.from_column == name).map(|f| ForeignKeyRef {
                    schema: schema.to_string(),
                    table: f.to_table.rsplit_once('.').map(|(_, t)| t.to_string()).unwrap_or_default(),
                    column: f.to_column.clone(),
                }),
                data_type: catalog_type(&ft),
                nullable: num(r, 7) == 0,
                default_value,
                comment: opt_text(r, 9),
                name,
            }
        })
        .collect())
}

/// Índices de la tabla (también los que crean PRIMARY KEY, UNIQUE y FOREIGN KEY), la clave primaria primero.
pub fn indexes(c: &mut Conn, table: &str) -> R<Vec<IndexInfo>> {
    let sql = "SELECT TRIM(i.RDB$INDEX_NAME), COALESCE(i.RDB$UNIQUE_FLAG, 0), TRIM(s.RDB$FIELD_NAME), i.RDB$EXPRESSION_SOURCE,
                      COALESCE(i.RDB$INDEX_TYPE, 0), TRIM(rc.RDB$CONSTRAINT_TYPE)
                 FROM RDB$INDICES i
                 LEFT JOIN RDB$INDEX_SEGMENTS s ON s.RDB$INDEX_NAME = i.RDB$INDEX_NAME
                 LEFT JOIN RDB$RELATION_CONSTRAINTS rc ON rc.RDB$INDEX_NAME = i.RDB$INDEX_NAME
                WHERE i.RDB$RELATION_NAME = ? ORDER BY i.RDB$INDEX_NAME, s.RDB$FIELD_POSITION";
    let mut out: Vec<IndexInfo> = Vec::new();
    for r in rows(c, sql, Some(table))? {
        let (name, column) = (text(&r, 0), opt_text(&r, 2).or_else(|| opt_text(&r, 3)).unwrap_or_default());
        match out.iter_mut().find(|i| i.name == name) {
            Some(i) => i.columns.push(column),
            None => out.push(IndexInfo {
                name,
                columns: vec![column],
                is_unique: num(&r, 1) == 1,
                is_primary: text(&r, 5) == "PRIMARY KEY",
                method: if num(&r, 4) == 1 { "btree desc".into() } else { "btree".into() },
            }),
        }
    }
    out.sort_by_key(|i| !i.is_primary);
    Ok(out)
}
