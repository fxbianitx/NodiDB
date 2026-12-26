//! DDL de una tabla o vista. SQL Server no tiene `SHOW CREATE TABLE`: el de las tablas se arma desde
//! `sys.*` (columnas, clave primaria, únicas, foráneas, CHECK e índices); el de vistas y módulos es su
//! definición guardada.

use super::catalog::{ident, not_found, unwrap_parens, OBJECT, TYPE_JOINS, TYPE_SQL};
use super::{flag, opt_text, rows, text, Client};
use crate::modules::shared::errors::AppError;
use crate::modules::shared::i18n::t;

type R<T> = Result<T, AppError>;
/// Clave foránea: nombre, columnas, tabla destino, columnas destino y acciones.
type ForeignKey = (String, Vec<String>, String, Vec<String>, String);
/// Índice: nombre, cabecera, columnas clave, incluidas y filtro.
type Index = (String, String, Vec<String>, Vec<String>, Option<String>);

pub async fn ddl(c: &mut Client, engine: &str, schema: &str, table: &str) -> R<String> {
    let kind = rows(c, engine, &format!("SELECT o.type, OBJECT_DEFINITION(o.object_id) FROM sys.objects o WHERE o.object_id = {OBJECT}"), &[schema, table]).await?;
    let Some(row) = kind.first() else { return Err(not_found(engine, schema, table)) };
    if text(&row[0]).trim() != "U" {
        return opt_text(&row[1])
            .map(|d| format!("{}\nGO", d.trim()))
            .ok_or_else(|| AppError::new(t!("driver.thisObjectsDefinitionIsEncryptedWith")).with_code("PERMISSION"));
    }
    let name = format!("{}.{}", ident(schema), ident(table));
    let mut lines = columns(c, engine, schema, table).await?;
    lines.extend(key_constraints(c, engine, schema, table).await?);
    lines.extend(foreign_keys(c, engine, schema, table).await?);
    lines.extend(checks(c, engine, schema, table).await?);
    let mut out = format!("CREATE TABLE {name} (\n    {}\n);", lines.join(",\n    "));
    for index in indexes(c, engine, schema, table, &name).await? {
        out.push_str("\n\n");
        out.push_str(&index);
    }
    Ok(out)
}

async fn columns(c: &mut Client, engine: &str, schema: &str, table: &str) -> R<Vec<String>> {
    let sql = format!(
        "SELECT c.name, {TYPE_SQL}, c.is_nullable, c.is_identity, CAST(ic.seed_value AS nvarchar(40)), CAST(ic.increment_value AS nvarchar(40)),
                dc.name, dc.definition, cc.definition, cc.is_persisted, c.collation_name,
                CASE WHEN c.collation_name <> CAST(DATABASEPROPERTYEX(DB_NAME(), 'Collation') AS sysname) THEN 1 ELSE 0 END
           FROM sys.columns c
           {TYPE_JOINS}
           LEFT JOIN sys.identity_columns ic ON ic.object_id = c.object_id AND ic.column_id = c.column_id
           LEFT JOIN sys.default_constraints dc ON dc.object_id = c.default_object_id
           LEFT JOIN sys.computed_columns cc ON cc.object_id = c.object_id AND cc.column_id = c.column_id
          WHERE c.object_id = {OBJECT}
          ORDER BY c.column_id"
    );
    Ok(rows(c, engine, &sql, &[schema, table])
        .await?
        .iter()
        .map(|r| {
            let name = ident(&text(&r[0]));
            if let Some(expr) = opt_text(&r[8]) {
                return format!("{name} AS {}{}", expr, if flag(&r[9]) { " PERSISTED" } else { "" });
            }
            let mut s = format!("{name} {}", text(&r[1]));
            if flag(&r[11]) {
                s.push_str(&format!(" COLLATE {}", text(&r[10])));
            }
            if flag(&r[3]) {
                s.push_str(&format!(" IDENTITY({},{})", text(&r[4]), text(&r[5])));
            }
            s.push_str(if flag(&r[2]) { " NULL" } else { " NOT NULL" });
            if let Some(def) = opt_text(&r[7]) {
                s.push_str(&format!(" CONSTRAINT {} DEFAULT {def}", ident(&text(&r[6]))));
            }
            s
        })
        .collect())
}

/// Clave primaria y restricciones UNIQUE.
async fn key_constraints(c: &mut Client, engine: &str, schema: &str, table: &str) -> R<Vec<String>> {
    let sql = format!(
        "SELECT k.name, k.type, i.type_desc, col.name, ic.is_descending_key
           FROM sys.key_constraints k
           JOIN sys.indexes i ON i.object_id = k.parent_object_id AND i.index_id = k.unique_index_id
           JOIN sys.index_columns ic ON ic.object_id = i.object_id AND ic.index_id = i.index_id AND ic.is_included_column = 0
           JOIN sys.columns col ON col.object_id = ic.object_id AND col.column_id = ic.column_id
          WHERE k.parent_object_id = {OBJECT}
          ORDER BY k.type, k.name, ic.key_ordinal"
    );
    let mut out: Vec<(String, String)> = Vec::new();
    for r in rows(c, engine, &sql, &[schema, table]).await? {
        let name = text(&r[0]);
        let col = format!("{}{}", ident(&text(&r[3])), if flag(&r[4]) { " DESC" } else { "" });
        match out.last_mut() {
            Some((n, cols)) if *n == name => cols.push_str(&format!(", {col}")),
            _ => {
                let kind = if text(&r[1]).trim() == "PK" { "PRIMARY KEY" } else { "UNIQUE" };
                out.push((name.clone(), format!("CONSTRAINT {} {kind} {} ({col}", ident(&name), text(&r[2]))));
            }
        }
    }
    Ok(out.into_iter().map(|(_, s)| format!("{s})")).collect())
}

async fn foreign_keys(c: &mut Client, engine: &str, schema: &str, table: &str) -> R<Vec<String>> {
    let sql = format!(
        "SELECT fk.name, pc.name, SCHEMA_NAME(ro.schema_id), ro.name, rc.name, fk.delete_referential_action_desc, fk.update_referential_action_desc
           FROM sys.foreign_keys fk
           JOIN sys.foreign_key_columns f ON f.constraint_object_id = fk.object_id
           JOIN sys.columns pc ON pc.object_id = f.parent_object_id AND pc.column_id = f.parent_column_id
           JOIN sys.objects ro ON ro.object_id = f.referenced_object_id
           JOIN sys.columns rc ON rc.object_id = f.referenced_object_id AND rc.column_id = f.referenced_column_id
          WHERE fk.parent_object_id = {OBJECT}
          ORDER BY fk.name, f.constraint_column_id"
    );
    let mut out: Vec<ForeignKey> = Vec::new();
    for r in rows(c, engine, &sql, &[schema, table]).await? {
        let name = text(&r[0]);
        let (from, to) = (ident(&text(&r[1])), ident(&text(&r[4])));
        match out.last_mut() {
            Some(last) if last.0 == name => {
                last.1.push(from);
                last.3.push(to);
            }
            _ => {
                let action = |what: &str, v: String| if v == "NO_ACTION" { String::new() } else { format!(" ON {what} {}", v.replace('_', " ")) };
                let actions = format!("{}{}", action("DELETE", text(&r[5])), action("UPDATE", text(&r[6])));
                out.push((name, vec![from], format!("{}.{}", ident(&text(&r[2])), ident(&text(&r[3]))), vec![to], actions));
            }
        }
    }
    Ok(out
        .into_iter()
        .map(|(name, from, target, to, actions)| {
            format!("CONSTRAINT {} FOREIGN KEY ({}) REFERENCES {target} ({}){actions}", ident(&name), from.join(", "), to.join(", "))
        })
        .collect())
}

async fn checks(c: &mut Client, engine: &str, schema: &str, table: &str) -> R<Vec<String>> {
    let sql = format!("SELECT name, definition FROM sys.check_constraints WHERE parent_object_id = {OBJECT} ORDER BY name");
    Ok(rows(c, engine, &sql, &[schema, table])
        .await?
        .iter()
        .map(|r| format!("CONSTRAINT {} CHECK ({})", ident(&text(&r[0])), unwrap_parens(&text(&r[1]))))
        .collect())
}

/// Índices que no vienen de una restricción (esos ya están en el CREATE TABLE).
async fn indexes(c: &mut Client, engine: &str, schema: &str, table: &str, name: &str) -> R<Vec<String>> {
    let sql = format!(
        "SELECT i.name, i.is_unique, i.type_desc, col.name, ic.is_descending_key, ic.is_included_column, i.filter_definition
           FROM sys.indexes i
           JOIN sys.index_columns ic ON ic.object_id = i.object_id AND ic.index_id = i.index_id
           JOIN sys.columns col ON col.object_id = ic.object_id AND col.column_id = ic.column_id
          WHERE i.object_id = {OBJECT} AND i.index_id > 0 AND i.is_primary_key = 0 AND i.is_unique_constraint = 0 AND i.is_hypothetical = 0
          ORDER BY i.name, ic.is_included_column, ic.key_ordinal, ic.index_column_id"
    );
    let mut out: Vec<Index> = Vec::new();
    for r in rows(c, engine, &sql, &[schema, table]).await? {
        let index = text(&r[0]);
        let col = ident(&text(&r[3]));
        if out.last().map_or(true, |l| l.0 != index) {
            let head = format!("CREATE {}{} INDEX {} ON {name}", if flag(&r[1]) { "UNIQUE " } else { "" }, text(&r[2]), ident(&index));
            out.push((index, head, Vec::new(), Vec::new(), opt_text(&r[6])));
        }
        let last = out.last_mut().expect("recién añadido");
        if flag(&r[5]) {
            last.3.push(col);
        } else {
            last.2.push(format!("{col}{}", if flag(&r[4]) { " DESC" } else { "" }));
        }
    }
    Ok(out
        .into_iter()
        .map(|(_, head, keys, include, filter)| {
            let mut s = if keys.is_empty() { head } else { format!("{head} ({})", keys.join(", ")) };
            if !include.is_empty() {
                s.push_str(&format!(" INCLUDE ({})", include.join(", ")));
            }
            if let Some(f) = filter {
                s.push_str(&format!(" WHERE {}", unwrap_parens(&f)));
            }
            format!("{s};")
        })
        .collect())
}
