//! Procedimientos y funciones del usuario, y el DDL de una tabla o vista (Firebird no lo guarda: se reconstruye).

use super::catalog::{columns, indexes, num, opt_text, relations, rows, table, text, R};
use super::run::Conn;
use super::values::{catalog_type, ident, FieldType};
use crate::modules::explorer::dtos::{FunctionSummary, TableKind};

/// Procedimientos (los de SELECT y los de EXECUTE) y funciones PSQL/UDR fuera de paquetes.
pub fn functions(c: &mut Conn, schema: &str) -> R<Vec<FunctionSummary>> {
    let sql = "SELECT TRIM(p.RDB$PROCEDURE_NAME), 0,
                      (SELECT LIST(TRIM(a.RDB$PARAMETER_NAME), ', ') FROM RDB$PROCEDURE_PARAMETERS a
                        WHERE a.RDB$PROCEDURE_NAME = p.RDB$PROCEDURE_NAME AND a.RDB$PACKAGE_NAME IS NULL AND a.RDB$PARAMETER_TYPE = 0),
                      (SELECT LIST(TRIM(a.RDB$PARAMETER_NAME), ', ') FROM RDB$PROCEDURE_PARAMETERS a
                        WHERE a.RDB$PROCEDURE_NAME = p.RDB$PROCEDURE_NAME AND a.RDB$PACKAGE_NAME IS NULL AND a.RDB$PARAMETER_TYPE = 1),
                      NULL, NULL, NULL, NULL, NULL
                 FROM RDB$PROCEDURES p WHERE COALESCE(p.RDB$SYSTEM_FLAG, 0) = 0 AND p.RDB$PACKAGE_NAME IS NULL
               UNION ALL
               SELECT TRIM(f.RDB$FUNCTION_NAME), 1,
                      (SELECT LIST(TRIM(a.RDB$ARGUMENT_NAME), ', ') FROM RDB$FUNCTION_ARGUMENTS a
                        WHERE a.RDB$FUNCTION_NAME = f.RDB$FUNCTION_NAME AND a.RDB$PACKAGE_NAME IS NULL AND a.RDB$ARGUMENT_POSITION <> f.RDB$RETURN_ARGUMENT),
                      NULL, t.RDB$FIELD_TYPE, COALESCE(t.RDB$FIELD_SUB_TYPE, 0), t.RDB$FIELD_LENGTH, t.RDB$FIELD_PRECISION, COALESCE(t.RDB$FIELD_SCALE, 0)
                 FROM RDB$FUNCTIONS f
                 LEFT JOIN RDB$FUNCTION_ARGUMENTS ra ON ra.RDB$FUNCTION_NAME = f.RDB$FUNCTION_NAME AND ra.RDB$PACKAGE_NAME IS NULL
                       AND ra.RDB$ARGUMENT_POSITION = f.RDB$RETURN_ARGUMENT
                 LEFT JOIN RDB$FIELDS t ON t.RDB$FIELD_NAME = ra.RDB$FIELD_SOURCE
                WHERE COALESCE(f.RDB$SYSTEM_FLAG, 0) = 0 AND f.RDB$PACKAGE_NAME IS NULL
                ORDER BY 1";
    Ok(rows(c, sql, None)?
        .iter()
        .map(|r| {
            let return_type = if num(r, 1) == 0 {
                opt_text(r, 3).map(|outs| format!("procedure ({outs})")).unwrap_or_else(|| "procedure".into())
            } else {
                let ft = FieldType {
                    field_type: num(r, 4) as i16,
                    sub_type: num(r, 5) as i16,
                    length: num(r, 6) as i16,
                    char_length: None,
                    precision: r.get::<Option<i64>>(7).ok().flatten().map(|v| v as i16),
                    scale: num(r, 8) as i16,
                };
                catalog_type(&ft)
            };
            FunctionSummary { schema: schema.to_string(), name: text(r, 0), return_type, arguments: text(r, 2) }
        })
        .collect())
}

fn view_ddl(c: &mut Conn, name: &str) -> R<String> {
    let src = rows(c, "SELECT r.RDB$VIEW_SOURCE FROM RDB$RELATIONS r WHERE r.RDB$RELATION_NAME = ?", Some(name))?;
    let body = src.first().map(|r| text(r, 0)).unwrap_or_default();
    Ok(format!("CREATE VIEW {} AS\n{};", ident(name), body.trim_end_matches(';')))
}

/// CREATE TABLE con columnas, clave primaria y claves foráneas, más los CREATE INDEX que no salen de una restricción.
pub fn ddl(c: &mut Conn, schema: &str, name: &str) -> R<String> {
    if table(c, schema, name)?.kind == TableKind::View {
        return view_ddl(c, name);
    }
    let cols = columns(c, schema, name)?;
    let mut lines: Vec<String> = cols
        .iter()
        .map(|col| {
            let mut l = format!("  {} ", ident(&col.name));
            match col.default_value.as_deref() {
                Some(d) if d.starts_with("COMPUTED BY") => l.push_str(d),
                Some(d) if d.starts_with("GENERATED") => l.push_str(&format!("{} {d}", col.data_type.to_uppercase())),
                Some(d) => l.push_str(&format!("{} DEFAULT {d}", col.data_type.to_uppercase())),
                None => l.push_str(&col.data_type.to_uppercase()),
            }
            if !col.nullable {
                l.push_str(" NOT NULL");
            }
            l
        })
        .collect();
    let all_indexes = indexes(c, name)?;
    if let Some(pk) = all_indexes.iter().find(|i| i.is_primary) {
        lines.push(format!("  PRIMARY KEY ({})", pk.columns.iter().map(|c| ident(c)).collect::<Vec<_>>().join(", ")));
    }
    let fks = relations(c, schema, name, false)?;
    let mut seen: Vec<&str> = Vec::new();
    for fk in &fks {
        if seen.contains(&fk.constraint_name.as_str()) {
            continue;
        }
        seen.push(&fk.constraint_name);
        let parts: Vec<_> = fks.iter().filter(|f| f.constraint_name == fk.constraint_name).collect();
        let to = fk.to_table.rsplit_once('.').map(|(_, t)| t).unwrap_or(&fk.to_table);
        lines.push(format!(
            "  CONSTRAINT {} FOREIGN KEY ({}) REFERENCES {} ({})",
            ident(&fk.constraint_name),
            parts.iter().map(|p| ident(&p.from_column)).collect::<Vec<_>>().join(", "),
            ident(to),
            parts.iter().map(|p| ident(&p.to_column)).collect::<Vec<_>>().join(", "),
        ));
    }
    let mut out = format!("CREATE TABLE {} (\n{}\n);", ident(name), lines.join(",\n"));
    let constraint_indexes: Vec<String> = rows(
        c,
        "SELECT TRIM(rc.RDB$INDEX_NAME) FROM RDB$RELATION_CONSTRAINTS rc WHERE rc.RDB$RELATION_NAME = ? AND rc.RDB$INDEX_NAME IS NOT NULL",
        Some(name),
    )?
    .iter()
    .map(|r| text(r, 0))
    .collect();
    for idx in all_indexes.iter().filter(|i| !constraint_indexes.contains(&i.name)) {
        let unique = if idx.is_unique { "UNIQUE " } else { "" };
        let desc = if idx.method.ends_with("desc") { "DESCENDING " } else { "" };
        out.push_str(&format!(
            "\n\nCREATE {unique}{desc}INDEX {} ON {} ({});",
            ident(&idx.name),
            ident(name),
            idx.columns.iter().map(|c| ident(c)).collect::<Vec<_>>().join(", ")
        ));
    }
    Ok(out)
}
