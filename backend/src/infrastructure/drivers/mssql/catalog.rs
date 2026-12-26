//! Catálogo de SQL Server desde las vistas `sys.*` de la base actual (cada pool tiene su base).
//! Los comentarios son la propiedad extendida `MS_Description`, como en SSMS.

use serde_json::Value;

use super::errors::db_message;
use super::{flag, num, opt_text, rows, text, Client};
use crate::modules::explorer::dtos::{
    ColumnInfo, DatabaseInfo, ForeignKeyRef, FunctionSummary, IndexInfo, RelationInfo, SchemaInfo, TableKind, TableSummary,
};
use crate::modules::shared::errors::AppError;

type R<T> = Result<T, AppError>;

/// Bases del sistema: se ocultan salvo que no haya otras.
const SYSTEM_DATABASES: [&str; 4] = ["master", "tempdb", "model", "msdb"];

/// Tipo declarado completo (`nvarchar(50)`, `decimal(10,2)`, `datetime2(3)`). Los tipos alias se muestran
/// con su tipo base. Usa `c` (sys.columns), `t` (su tipo) y `bt` (el tipo base de un alias).
pub const TYPE_SQL: &str = "CASE
    WHEN COALESCE(bt.name, t.name) IN ('varchar','char','varbinary','binary')
      THEN COALESCE(bt.name, t.name) + '(' + CASE WHEN c.max_length = -1 THEN 'max' ELSE CAST(c.max_length AS varchar(10)) END + ')'
    WHEN COALESCE(bt.name, t.name) IN ('nvarchar','nchar')
      THEN COALESCE(bt.name, t.name) + '(' + CASE WHEN c.max_length = -1 THEN 'max' ELSE CAST(c.max_length / 2 AS varchar(10)) END + ')'
    WHEN COALESCE(bt.name, t.name) IN ('decimal','numeric')
      THEN COALESCE(bt.name, t.name) + '(' + CAST(c.precision AS varchar(3)) + ',' + CAST(c.scale AS varchar(3)) + ')'
    WHEN COALESCE(bt.name, t.name) IN ('datetime2','time','datetimeoffset')
      THEN COALESCE(bt.name, t.name) + '(' + CAST(c.scale AS varchar(3)) + ')'
    ELSE COALESCE(bt.name, t.name) END";

/// Une `c` con su tipo `t` y, si es un alias, su tipo base `bt`.
pub const TYPE_JOINS: &str = "JOIN sys.types t ON t.user_type_id = c.user_type_id
    LEFT JOIN sys.types bt ON bt.user_type_id = c.system_type_id AND t.is_user_defined = 1 AND t.is_assembly_type = 0";

/// `[nombre]` (`]` se duplica).
pub fn ident(name: &str) -> String {
    format!("[{}]", name.replace(']', "]]"))
}

/// `N'texto'` (comillas duplicadas).
pub fn literal(value: &str) -> String {
    format!("N'{}'", value.replace('\'', "''"))
}

/// Mismo error que daría el servidor (208), para que se explique igual.
pub fn not_found(engine: &str, schema: &str, table: &str) -> AppError {
    AppError::from_db(db_message(engine, 208, &format!("Invalid object name '{schema}.{table}'.")))
}

pub async fn databases(c: &mut Client, engine: &str) -> R<Vec<DatabaseInfo>> {
    // Solo las que el usuario puede abrir y están en línea.
    let names: Vec<String> =
        rows(c, engine, "SELECT name FROM sys.databases WHERE state = 0 AND HAS_DBACCESS(name) = 1 ORDER BY name", &[]).await?.iter().map(|r| text(&r[0])).collect();
    let user: Vec<String> = names.iter().filter(|n| !SYSTEM_DATABASES.contains(&n.as_str())).cloned().collect();
    Ok((if user.is_empty() { names } else { user }).into_iter().map(|name| DatabaseInfo { name }).collect())
}

pub async fn schemas(c: &mut Client, engine: &str) -> R<Vec<SchemaInfo>> {
    // Sin los esquemas internos ni los de los roles fijos (`db_owner`…); `dbo` primero.
    let sql = "SELECT s.name FROM sys.schemas s
               WHERE s.name NOT IN ('sys', 'INFORMATION_SCHEMA', 'guest') AND s.schema_id < 16384
               ORDER BY CASE WHEN s.name = 'dbo' THEN 0 ELSE 1 END, s.name";
    Ok(rows(c, engine, sql, &[]).await?.iter().map(|r| SchemaInfo { name: text(&r[0]) }).collect())
}

const TABLES_SQL: &str = "SELECT o.name, o.type, CAST(COALESCE(r.n, 0) AS bigint), CAST(COALESCE(z.pages, 0) * 8192 AS bigint),
       CAST(ep.value AS nvarchar(4000))
  FROM sys.objects o
  JOIN sys.schemas s ON s.schema_id = o.schema_id
  OUTER APPLY (SELECT SUM(p.rows) AS n FROM sys.partitions p WHERE p.object_id = o.object_id AND p.index_id IN (0, 1)) r
  OUTER APPLY (SELECT SUM(a.total_pages) AS pages FROM sys.partitions p
               JOIN sys.allocation_units a ON a.container_id = p.partition_id WHERE p.object_id = o.object_id) z
  LEFT JOIN sys.extended_properties ep ON ep.class = 1 AND ep.major_id = o.object_id AND ep.minor_id = 0 AND ep.name = 'MS_Description'
 WHERE s.name = @P1 AND o.type IN ('U', 'V') AND o.is_ms_shipped = 0";

fn summary(schema: &str, r: &[Value]) -> TableSummary {
    TableSummary {
        schema: schema.to_string(),
        name: text(&r[0]),
        kind: if text(&r[1]).trim() == "U" { TableKind::Table } else { TableKind::View },
        estimated_rows: num(&r[2]),
        size_bytes: num(&r[3]),
        comment: opt_text(&r[4]),
    }
}

pub async fn tables(c: &mut Client, engine: &str, schema: &str) -> R<Vec<TableSummary>> {
    let list = rows(c, engine, &format!("{TABLES_SQL} ORDER BY o.name"), &[schema]).await?;
    Ok(list.iter().map(|r| summary(schema, r)).collect())
}

pub async fn table(c: &mut Client, engine: &str, schema: &str, name: &str) -> R<TableSummary> {
    let list = rows(c, engine, &format!("{TABLES_SQL} AND o.name = @P2"), &[schema, name]).await?;
    list.first().map(|r| summary(schema, r)).ok_or_else(|| not_found(engine, schema, name))
}

/// `OBJECT_ID` de `[esquema].[tabla]` a partir de @P1 y @P2.
pub const OBJECT: &str = "OBJECT_ID(QUOTENAME(@P1) + '.' + QUOTENAME(@P2))";

pub async fn columns(c: &mut Client, engine: &str, schema: &str, table: &str) -> R<Vec<ColumnInfo>> {
    let sql = format!(
        "SELECT c.name, {TYPE_SQL}, c.is_nullable,
                COALESCE(dc.definition, CASE WHEN c.is_identity = 1 THEN 'IDENTITY' END,
                         CASE WHEN cc.definition IS NOT NULL THEN 'AS ' + cc.definition END),
                CASE WHEN pk.column_id IS NULL THEN 0 ELSE 1 END, fk.rs, fk.rt, fk.rc, CAST(ep.value AS nvarchar(4000))
           FROM sys.columns c
           {TYPE_JOINS}
           LEFT JOIN sys.default_constraints dc ON dc.object_id = c.default_object_id
           LEFT JOIN sys.computed_columns cc ON cc.object_id = c.object_id AND cc.column_id = c.column_id
           LEFT JOIN (SELECT ic.object_id, ic.column_id FROM sys.indexes i
                        JOIN sys.index_columns ic ON ic.object_id = i.object_id AND ic.index_id = i.index_id
                       WHERE i.is_primary_key = 1) pk ON pk.object_id = c.object_id AND pk.column_id = c.column_id
           OUTER APPLY (SELECT TOP 1 SCHEMA_NAME(ro.schema_id) AS rs, ro.name AS rt, rc.name AS rc
                          FROM sys.foreign_key_columns f
                          JOIN sys.objects ro ON ro.object_id = f.referenced_object_id
                          JOIN sys.columns rc ON rc.object_id = f.referenced_object_id AND rc.column_id = f.referenced_column_id
                         WHERE f.parent_object_id = c.object_id AND f.parent_column_id = c.column_id) fk
           LEFT JOIN sys.extended_properties ep ON ep.class = 1 AND ep.major_id = c.object_id AND ep.minor_id = c.column_id AND ep.name = 'MS_Description'
          WHERE c.object_id = {OBJECT}
          ORDER BY c.column_id"
    );
    Ok(rows(c, engine, &sql, &[schema, table])
        .await?
        .iter()
        .map(|r| ColumnInfo {
            name: text(&r[0]),
            data_type: text(&r[1]),
            nullable: flag(&r[2]),
            default_value: opt_text(&r[3]).map(|d| unwrap_parens(&d)),
            is_primary_key: flag(&r[4]),
            foreign_key: match (opt_text(&r[5]), opt_text(&r[6]), opt_text(&r[7])) {
                (Some(schema), Some(table), Some(column)) => Some(ForeignKeyRef { schema, table, column }),
                _ => None,
            },
            comment: opt_text(&r[8]),
        })
        .collect())
}

/// SQL Server guarda los valores por defecto entre paréntesis: «((0))» → «0», «(getdate())» → «getdate()».
pub fn unwrap_parens(s: &str) -> String {
    let mut t = s.trim();
    while t.starts_with('(') && t.ends_with(')') && balanced(&t[1..t.len() - 1]) {
        t = &t[1..t.len() - 1];
    }
    t.to_string()
}

fn balanced(s: &str) -> bool {
    let mut depth = 0i32;
    let mut quoted = false;
    for c in s.chars() {
        match c {
            '\'' => quoted = !quoted,
            '(' if !quoted => depth += 1,
            ')' if !quoted => {
                depth -= 1;
                if depth < 0 {
                    return false;
                }
            }
            _ => {}
        }
    }
    depth == 0
}

pub async fn functions(c: &mut Client, engine: &str, schema: &str) -> R<Vec<FunctionSummary>> {
    let sql = "SELECT o.name,
                      CASE WHEN o.type IN ('IF', 'TF', 'FT') THEN 'TABLE'
                           WHEN o.type IN ('P', 'PC') THEN ''
                           ELSE (SELECT TYPE_NAME(p.user_type_id) FROM sys.parameters p WHERE p.object_id = o.object_id AND p.parameter_id = 0) END,
                      STUFF((SELECT ', ' + p.name + ' ' + TYPE_NAME(p.user_type_id) + CASE WHEN p.is_output = 1 THEN ' OUTPUT' ELSE '' END
                               FROM sys.parameters p WHERE p.object_id = o.object_id AND p.parameter_id > 0
                              ORDER BY p.parameter_id FOR XML PATH(''), TYPE).value('.', 'nvarchar(max)'), 1, 2, '')
                 FROM sys.objects o JOIN sys.schemas s ON s.schema_id = o.schema_id
                WHERE s.name = @P1 AND o.type IN ('FN', 'IF', 'TF', 'FS', 'FT', 'P', 'PC') AND o.is_ms_shipped = 0
                ORDER BY o.name";
    Ok(rows(c, engine, sql, &[schema])
        .await?
        .iter()
        .map(|r| FunctionSummary { schema: schema.to_string(), name: text(&r[0]), return_type: text(&r[1]), arguments: text(&r[2]) })
        .collect())
}

pub async fn indexes(c: &mut Client, engine: &str, schema: &str, table: &str) -> R<Vec<IndexInfo>> {
    let sql = format!(
        "SELECT i.name, i.is_primary_key, i.is_unique, LOWER(i.type_desc), col.name
           FROM sys.indexes i
           JOIN sys.index_columns ic ON ic.object_id = i.object_id AND ic.index_id = i.index_id AND ic.is_included_column = 0
           JOIN sys.columns col ON col.object_id = ic.object_id AND col.column_id = ic.column_id
          WHERE i.object_id = {OBJECT} AND i.index_id > 0 AND i.is_hypothetical = 0
          ORDER BY i.is_primary_key DESC, i.name, ic.key_ordinal, ic.index_column_id"
    );
    let mut out: Vec<IndexInfo> = Vec::new();
    for r in rows(c, engine, &sql, &[schema, table]).await? {
        let name = text(&r[0]);
        match out.last_mut() {
            Some(last) if last.name == name => last.columns.push(text(&r[4])),
            _ => out.push(IndexInfo {
                name,
                is_primary: flag(&r[1]),
                is_unique: flag(&r[2]),
                method: text(&r[3]),
                columns: vec![text(&r[4])],
            }),
        }
    }
    Ok(out)
}

/// `outgoing`: claves foráneas de esta tabla; si no, las que apuntan a ella.
pub async fn relations(c: &mut Client, engine: &str, schema: &str, table: &str, outgoing: bool) -> R<Vec<RelationInfo>> {
    let side = if outgoing { "fk.parent_object_id" } else { "fk.referenced_object_id" };
    let sql = format!(
        "SELECT SCHEMA_NAME(po.schema_id) + '.' + po.name, pc.name, SCHEMA_NAME(ro.schema_id) + '.' + ro.name, rc.name, fk.name
           FROM sys.foreign_keys fk
           JOIN sys.foreign_key_columns f ON f.constraint_object_id = fk.object_id
           JOIN sys.objects po ON po.object_id = f.parent_object_id
           JOIN sys.columns pc ON pc.object_id = f.parent_object_id AND pc.column_id = f.parent_column_id
           JOIN sys.objects ro ON ro.object_id = f.referenced_object_id
           JOIN sys.columns rc ON rc.object_id = f.referenced_object_id AND rc.column_id = f.referenced_column_id
          WHERE {side} = {OBJECT}
          ORDER BY fk.name, f.constraint_column_id"
    );
    Ok(rows(c, engine, &sql, &[schema, table])
        .await?
        .iter()
        .map(|r| RelationInfo {
            from_table: text(&r[0]),
            from_column: text(&r[1]),
            to_table: text(&r[2]),
            to_column: text(&r[3]),
            constraint_name: text(&r[4]),
        })
        .collect())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn cita_y_limpia_valores() {
        assert_eq!(ident("a]b"), "[a]]b]");
        assert_eq!(literal("O'Brien"), "N'O''Brien'");
        assert_eq!(unwrap_parens("((0))"), "0");
        assert_eq!(unwrap_parens("(getdate())"), "getdate()");
        assert_eq!(unwrap_parens("(N'a(b')"), "N'a(b'");
        assert_eq!(unwrap_parens("(1)+(2)"), "(1)+(2)");
    }
}
