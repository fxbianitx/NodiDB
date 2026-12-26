//! Explorador de libSQL: `sqlite_master` y las funciones `pragma_*` de SQLite, consultadas con SELECT (una
//! sentencia, nombres como parámetros `?`). «Esquema» = base adjunta (`main`).

use serde_json::Value;

use super::errors::missing_table;
use super::client::Client;
use super::values::ident;
use crate::modules::explorer::dtos::{ColumnInfo, ForeignKeyRef, IndexInfo, RelationInfo, SchemaInfo, TableKind, TableSummary};
use crate::modules::shared::errors::AppError;

type R<T> = Result<T, AppError>;

/// Con más tablas que esto no se cuentan filas al listar (sería lento por red): salen con 0.
const COUNT_TABLES_UP_TO: usize = 50;

fn s(v: &Value) -> String {
    match &v["value"] {
        Value::String(s) => s.clone(),
        Value::Null => String::new(),
        other => other.to_string(),
    }
}

fn i(v: &Value) -> i64 {
    s(v).parse().unwrap_or(0)
}

fn opt(v: &Value) -> Option<String> {
    (v["type"] != "null").then(|| s(v))
}

pub async fn schemas(c: &Client) -> R<Vec<SchemaInfo>> {
    let rows = c.fetch("SELECT name FROM pragma_database_list WHERE name <> 'temp' ORDER BY seq", &[]).await?;
    Ok(rows.iter().map(|r| SchemaInfo { name: s(&r[0]) }).collect())
}

pub async fn tables(c: &Client, schema: &str, only: Option<&str>) -> R<Vec<TableSummary>> {
    let sql = format!(
        "SELECT name, type FROM {}.sqlite_master WHERE type IN ('table', 'view')
           AND name NOT LIKE 'sqlite\\_%' ESCAPE '\\' AND name NOT LIKE 'libsql\\_%' ESCAPE '\\' AND name NOT LIKE '\\_litestream%' ESCAPE '\\'
           AND (?1 = '' OR name = ?1) ORDER BY name",
        ident(schema)
    );
    let rows = c.fetch(&sql, &[only.unwrap_or("")]).await?;
    let mut list: Vec<TableSummary> = rows
        .iter()
        .map(|r| TableSummary {
            schema: schema.to_string(),
            name: s(&r[0]),
            kind: if s(&r[1]) == "view" { TableKind::View } else { TableKind::Table },
            estimated_rows: 0,
            size_bytes: 0,
            comment: None,
        })
        .collect();
    // Filas de todas las tablas en UNA consulta.
    let counted: Vec<&TableSummary> = list.iter().filter(|t| t.kind == TableKind::Table).collect();
    if !counted.is_empty() && counted.len() <= COUNT_TABLES_UP_TO {
        let parts: Vec<String> = counted
            .iter()
            .enumerate()
            .map(|(n, t)| format!("SELECT {n}, count(*) FROM {}.{}", ident(schema), ident(&t.name)))
            .collect();
        let names: Vec<String> = counted.iter().map(|t| t.name.clone()).collect();
        for r in c.fetch(&parts.join(" UNION ALL "), &[]).await? {
            let name = &names[i(&r[0]) as usize];
            if let Some(t) = list.iter_mut().find(|t| &t.name == name) {
                t.estimated_rows = i(&r[1]);
            }
        }
    }
    Ok(list)
}

pub async fn table(c: &Client, schema: &str, name: &str) -> R<TableSummary> {
    tables(c, schema, Some(name))
        .await?
        .into_iter()
        .next()
        .ok_or_else(|| missing_table(schema, name))
}

struct Fk {
    from_table: String,
    from: String,
    table: String,
    to: Option<String>,
    id: i64,
}

async fn foreign_keys(c: &Client, schema: &str, sql_filter: &str, arg: &str) -> R<Vec<Fk>> {
    let sql = format!(
        "SELECT m.name, f.id, f.\"table\", f.\"from\", f.\"to\" FROM {}.sqlite_master m, pragma_foreign_key_list(m.name, ?2) f
          WHERE m.type = 'table' AND {sql_filter} ORDER BY m.name, f.id, f.seq",
        ident(schema)
    );
    let rows = c.fetch(&sql, &[arg, schema]).await?;
    Ok(rows.iter().map(|r| Fk { from_table: s(&r[0]), id: i(&r[1]), table: s(&r[2]), from: s(&r[3]), to: opt(&r[4]) }).collect())
}

/// Columna de la PK de la tabla referenciada cuando la FK no la nombra (`REFERENCES t`).
async fn pk_of(c: &Client, schema: &str, table: &str) -> String {
    let rows = c.fetch("SELECT name FROM pragma_table_info(?1, ?2) WHERE pk > 0 ORDER BY pk", &[table, schema]).await.unwrap_or_default();
    rows.first().map(|r| s(&r[0])).unwrap_or_else(|| "rowid".into())
}

pub async fn columns(c: &Client, schema: &str, table: &str) -> R<Vec<ColumnInfo>> {
    let fks = foreign_keys(c, schema, "m.name = ?1", table).await?;
    let rows = c.fetch("SELECT name, type, \"notnull\", dflt_value, pk FROM pragma_table_info(?1, ?2) ORDER BY cid", &[table, schema]).await?;
    let mut out = Vec::new();
    for r in rows {
        let name = s(&r[0]);
        let foreign_key = match fks.iter().find(|f| f.from == name) {
            Some(f) => Some(ForeignKeyRef {
                schema: schema.to_string(),
                table: f.table.clone(),
                column: match &f.to {
                    Some(t) => t.clone(),
                    None => pk_of(c, schema, &f.table).await,
                },
            }),
            None => None,
        };
        let data_type = s(&r[1]).to_lowercase();
        out.push(ColumnInfo {
            nullable: i(&r[2]) == 0 && i(&r[4]) == 0,
            data_type: if data_type.is_empty() { "any".into() } else { data_type },
            name,
            default_value: opt(&r[3]),
            is_primary_key: i(&r[4]) > 0,
            foreign_key,
            comment: None,
        });
    }
    Ok(out)
}

pub async fn indexes(c: &Client, schema: &str, table: &str) -> R<Vec<IndexInfo>> {
    let rows = c
        .fetch(
            "SELECT il.name, il.\"unique\", il.origin, ii.name FROM pragma_index_list(?1, ?2) il, pragma_index_info(il.name, ?2) ii
              ORDER BY il.seq, ii.seqno",
            &[table, schema],
        )
        .await?;
    let mut out: Vec<IndexInfo> = Vec::new();
    for r in rows {
        let (name, column) = (s(&r[0]), s(&r[3]));
        match out.iter_mut().find(|x| x.name == name) {
            Some(x) => x.columns.push(column),
            None => out.push(IndexInfo { name, columns: vec![column], is_unique: i(&r[1]) == 1, is_primary: s(&r[2]) == "pk", method: "btree".into() }),
        }
    }
    // `INTEGER PRIMARY KEY` es el rowid y no tiene índice propio: se muestra igualmente.
    if !out.iter().any(|x| x.is_primary) {
        let pk: Vec<String> = columns(c, schema, table).await?.into_iter().filter(|c| c.is_primary_key).map(|c| c.name).collect();
        if !pk.is_empty() {
            out.insert(0, IndexInfo { name: format!("{table}_pkey (rowid)"), columns: pk, is_unique: true, is_primary: true, method: "btree".into() });
        }
    }
    Ok(out)
}

/// Claves foráneas que salen de `table` (`incoming` = false) o que apuntan a ella (true).
pub async fn relations(c: &Client, schema: &str, table: &str, incoming: bool) -> R<Vec<RelationInfo>> {
    let filter = if incoming { "f.\"table\" = ?1" } else { "m.name = ?1" };
    let mut out = Vec::new();
    for f in foreign_keys(c, schema, filter, table).await? {
        let to_column = match f.to {
            Some(t) => t,
            None => pk_of(c, schema, &f.table).await,
        };
        out.push(RelationInfo {
            constraint_name: format!("fk_{}_{}", f.from_table, f.id),
            from_table: format!("{schema}.{}", f.from_table),
            from_column: f.from,
            to_table: format!("{schema}.{}", f.table),
            to_column,
        });
    }
    Ok(out)
}

/// SQL original guardado por SQLite: tabla o vista, sus índices y sus triggers.
pub async fn ddl(c: &Client, schema: &str, table: &str) -> R<String> {
    let sql = format!(
        "SELECT sql FROM {}.sqlite_master WHERE sql IS NOT NULL AND (name = ?1 OR tbl_name = ?1)
          ORDER BY CASE type WHEN 'table' THEN 0 WHEN 'view' THEN 0 WHEN 'index' THEN 1 ELSE 2 END, name",
        ident(schema)
    );
    let parts: Vec<String> = c.fetch(&sql, &[table]).await?.iter().map(|r| s(&r[0])).collect();
    if parts.is_empty() {
        return Err(missing_table(schema, table));
    }
    Ok(parts.iter().map(|p| format!("{};", p.trim_end_matches(';'))).collect::<Vec<_>>().join("\n\n"))
}
