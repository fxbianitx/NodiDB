//! Edición de filas desde el visor de tablas: reglas comunes a todos los motores.
//!
//! Cada driver aporta lo que solo él sabe (qué columnas forman la clave, cuáles se pueden escribir, si el
//! servidor admite escrituras) como `EditableTable` y ejecuta la sentencia a su manera. Aquí se decide si
//! la tabla es editable, se valida la petición y se comprueba que la fila no cambió desde que se cargó.
//!
//! Garantías de `update_row` en todos los motores:
//! - Una sola fila, identificada por su clave primaria completa, dentro de una transacción.
//! - Antes de escribir se bloquea la fila y se comparan los valores originales de las columnas cambiadas
//!   (convertidos igual que en la tabla): si alguien la cambió o la borró, no se escribe nada.
//! - Si la sentencia no afecta exactamente a una fila, se deshace.
//!
//! En la misma transacción se pueden añadir filas (solo las columnas que el usuario rellenó; el resto toma su
//! valor por defecto) y borrarlas por su clave primaria (si la fila ya no existe, no se borra nada).

pub mod dtos;
pub mod options;

#[cfg(test)]
mod tests;
#[cfg(test)]
pub mod testing;

use std::collections::HashSet;

use serde_json::Value;

use crate::modules::shared::errors::AppError;
use crate::modules::shared::i18n::{t, tr, Text};
use dtos::{AccessReason, ColumnEdit, ConnectionAccess, InputKind, NewRow, RowChange, TableAccess, UpdateRowsRequest};

/// Una columna vista por el editor.
#[derive(Debug, Clone)]
pub struct EditColumn {
    pub name: String,
    pub key: bool,
    /// Su tipo admite buscar por texto (no binario, no array).
    pub key_supported: bool,
    /// Su tipo y su definición permiten escribirla (no generada, no binaria…).
    pub writable: bool,
    /// El usuario tiene UPDATE sobre ella.
    pub can_update: bool,
    /// Se puede dar su valor al añadir una fila (permiso INSERT; no IDENTITY de SQL Server).
    pub can_insert: bool,
    /// Si se omite al añadir una fila, la base pone un valor (DEFAULT, autoincremento, IDENTITY, generada).
    pub has_default: bool,
    pub nullable: bool,
    /// Editor de la celda (ver `input_kind`).
    pub input: InputKind,
    /// Valores permitidos: ENUM, CHECK `IN (…)` o los dos valores de un booleano.
    pub options: Option<Vec<String>>,
}

impl EditColumn {
    /// Columna de texto normal, editable: los drivers la ajustan con lo que saben.
    pub fn new(name: impl Into<String>, data_type: &str) -> Self {
        Self {
            name: name.into(),
            key: false,
            key_supported: true,
            writable: true,
            can_update: true,
            can_insert: true,
            has_default: false,
            nullable: true,
            input: input_kind(data_type),
            options: None,
        }
    }

    /// Fija las opciones; un booleano sin opciones pasa a texto (no se sabe qué valores acepta el motor).
    pub fn with_options(mut self, options: Option<Vec<String>>) -> Self {
        match options {
            Some(o) if !o.is_empty() => {
                if self.input != InputKind::Boolean {
                    self.input = InputKind::Enum;
                }
                self.options = Some(o);
            }
            _ if self.input == InputKind::Boolean => self.input = InputKind::Text,
            _ => {}
        }
        self
    }

    /// Se puede escribir su valor en una fila nueva.
    pub fn insertable(&self) -> bool {
        self.writable && self.can_insert
    }
}

/// Editor según el nombre del tipo (en minúsculas, como lo da el catálogo de cada motor).
pub fn input_kind(data_type: &str) -> InputKind {
    let t = data_type.trim().to_lowercase();
    let base = t.split('(').next().unwrap_or(&t).trim();
    if t.contains("json") {
        InputKind::Json
    } else if base.starts_with("timestamp with time zone") || base == "timestamptz" {
        InputKind::DateTimeTz
    } else if base.starts_with("timestamp") || base.starts_with("datetime") {
        InputKind::DateTime
    } else if base == "date" {
        InputKind::Date
    } else if base.starts_with("time") && !base.contains("with time zone") && base != "timetz" {
        InputKind::Time
    } else if matches!(base, "boolean" | "bool") {
        InputKind::Boolean
    } else if is_number(base) {
        InputKind::Number
    } else {
        InputKind::Text
    }
}

/// Tipos numéricos por nombre exacto (sin «unsigned»): `point` o `interval` no son números aunque contengan «int».
fn is_number(base: &str) -> bool {
    let base = base.trim_end_matches(" unsigned").trim_end_matches(" zerofill").trim();
    matches!(
        base,
        "smallint" | "integer" | "int" | "bigint" | "tinyint" | "mediumint" | "int2" | "int4" | "int8" | "numeric" | "decimal"
            | "dec" | "real" | "double precision" | "double" | "float" | "float4" | "float8" | "money" | "smallserial"
            | "serial" | "bigserial" | "number" | "year"
    )
}

/// Lo que el driver sabe de la tabla para editarla.
#[derive(Debug, Clone)]
pub struct EditableTable {
    /// Tabla normal (no vista, ni vista materializada, ni tabla externa).
    pub is_table: bool,
    pub columns: Vec<EditColumn>,
    /// El usuario tiene INSERT / DELETE sobre la tabla.
    pub can_insert: bool,
    pub can_delete: bool,
}

impl EditableTable {
    /// Tabla con permiso para añadir y borrar: los drivers lo ajustan con lo que saben.
    pub fn new(is_table: bool, columns: Vec<EditColumn>) -> Self {
        Self { is_table, columns, can_insert: true, can_delete: true }
    }

    pub fn column(&self, name: &str) -> Option<&EditColumn> {
        self.columns.iter().find(|c| c.name == name)
    }

    pub fn key_columns(&self) -> impl Iterator<Item = &EditColumn> {
        self.columns.iter().filter(|c| c.key)
    }
}

/// ¿Se puede editar la tabla? El primer motivo que lo impide, en orden de importancia.
pub fn access(conn: &ConnectionAccess, table: &EditableTable) -> TableAccess {
    let key_columns: Vec<String> = table.key_columns().map(|c| c.name.clone()).collect();
    let read_only_columns: Vec<String> = table.columns.iter().filter(|c| !c.writable || !c.can_update).map(|c| c.name.clone()).collect();
    let reason = if !conn.writable {
        Some(conn.reason.unwrap_or(AccessReason::Unsupported))
    } else if !table.is_table {
        Some(AccessReason::NotATable)
    } else if key_columns.is_empty() {
        Some(AccessReason::NoPrimaryKey)
    } else if table.key_columns().any(|c| !c.key_supported) {
        Some(AccessReason::UnsupportedKey)
    } else if !table.columns.iter().any(|c| c.writable && c.can_update) {
        Some(AccessReason::NoPrivileges)
    } else {
        None
    };
    let columns = table
        .columns
        .iter()
        .map(|c| ColumnEdit {
            name: c.name.clone(),
            input: c.input,
            nullable: c.nullable,
            options: c.options.clone(),
            insertable: c.insertable(),
            has_default: c.has_default,
        })
        .collect();
    // Añadir y borrar: mismas condiciones salvo el permiso UPDATE (la fila se identifica por su clave).
    let rows_ok = matches!(reason, None | Some(AccessReason::NoPrivileges));
    TableAccess {
        editable: reason.is_none(),
        reason,
        key_columns,
        read_only_columns,
        columns,
        can_insert: rows_ok && table.can_insert,
        can_delete: rows_ok && table.can_delete,
    }
}

/// La petición ya validada, con los valores como texto (o NULL) listos para enlazar.
#[derive(Debug, Clone, PartialEq)]
pub struct Plan {
    /// Columnas a cambiar y su nuevo valor, en el orden de la tabla.
    pub set: Vec<(String, Option<String>)>,
    /// Clave con la que se busca la fila.
    pub key: Vec<(String, String)>,
    /// Clave después del cambio (distinta si se edita una columna de la clave).
    pub new_key: Vec<(String, String)>,
    /// Valor esperado de cada columna cambiada.
    pub original: Vec<(String, Value)>,
}

fn invalid(message: impl Into<Text>) -> AppError {
    AppError::new(message).with_code("VALIDATION")
}

/// Error si la tabla no se puede editar.
pub fn ensure_editable(access: &TableAccess) -> Result<(), AppError> {
    match access.reason {
        None => Ok(()),
        Some(reason) => Err(AppError::new(reason.message()).with_code("READ_ONLY")),
    }
}

/// Valor de la tabla → texto para enlazar como parámetro. Los números y booleanos se escriben como los
/// mostró la tabla; JSON (objetos y arrays) como texto JSON.
pub fn as_text(value: &Value) -> Option<String> {
    match value {
        Value::Null => None,
        Value::String(s) => Some(s.clone()),
        Value::Bool(b) => Some(b.to_string()),
        Value::Number(n) => Some(n.to_string()),
        other => Some(other.to_string()),
    }
}

pub fn plan(req: &RowChange, table: &EditableTable, access: &TableAccess) -> Result<Plan, AppError> {
    ensure_editable(access)?;
    if req.changes.is_empty() {
        return Err(invalid(t!("editing.thereAreNoChangesToSave")));
    }
    for name in req.changes.keys() {
        let Some(col) = table.column(name) else {
            return Err(invalid(t!("editing.theColumnNoLongerExistsIn", name = name)));
        };
        if !col.writable || !col.can_update {
            return Err(invalid(t!("editing.theColumnCantBeModified", name = name)).with_code("READ_ONLY"));
        }
        if !req.original.contains_key(name) {
            return Err(invalid(t!("editing.theOriginalValueOfIsMissing", name = name)));
        }
        if matches!(req.changes[name], Value::Array(_) | Value::Object(_)) {
            return Err(invalid(t!("editing.theNewValueOfMustBe", name = name)));
        }
    }
    let mut key = Vec::new();
    for col in table.key_columns() {
        match req.key.get(&col.name).and_then(as_text) {
            Some(v) => key.push((col.name.clone(), v)),
            None => return Err(invalid(t!("editing.theValueOfTheKeyIs", name = col.name))),
        }
    }
    let mut new_key = key.clone();
    for (name, value) in new_key.iter_mut() {
        if let Some(changed) = req.changes.get(name.as_str()) {
            *value = as_text(changed).ok_or_else(|| invalid(t!("editing.theKeyCantBeLeftEmpty", name = name)))?;
        }
    }
    // En el orden de la tabla: la sentencia sale igual cada vez.
    let changed = table.columns.iter().filter(|c| req.changes.contains_key(&c.name));
    let set = changed.clone().map(|c| (c.name.clone(), as_text(&req.changes[&c.name]))).collect();
    let original = changed.map(|c| (c.name.clone(), req.original[&c.name].clone())).collect();
    Ok(Plan { set, key, new_key, original })
}

/// Fila nueva validada: columnas que se dan (en el orden de la tabla) y su valor como texto o NULL.
#[derive(Debug, Clone, PartialEq)]
pub struct InsertPlan {
    pub values: Vec<(String, Option<String>)>,
}

/// Clave de una fila a borrar.
pub type DeletePlan = Vec<(String, String)>;

/// Todo lo que se guarda en una transacción.
#[derive(Debug, Clone, Default)]
pub struct Batch {
    pub deletes: Vec<DeletePlan>,
    pub updates: Vec<Plan>,
    pub inserts: Vec<InsertPlan>,
}

/// Un paso del guardado.
#[derive(Debug, Clone, Copy)]
pub enum Step<'a> {
    Delete(&'a DeletePlan),
    Update(&'a Plan),
    Insert(&'a InsertPlan),
}

impl Batch {
    /// En el orden de ejecución (borrar, editar, añadir), con la posición de cada paso en la petición:
    /// `rows`, luego `inserts`, luego `deletes` (la que lleva el error si ese paso falla).
    pub fn steps(&self) -> Vec<(usize, Step<'_>)> {
        let (u, i) = (self.updates.len(), self.inserts.len());
        let deletes = self.deletes.iter().enumerate().map(|(n, d)| (u + i + n, Step::Delete(d)));
        let updates = self.updates.iter().enumerate().map(|(n, p)| (n, Step::Update(p)));
        let inserts = self.inserts.iter().enumerate().map(|(n, p)| (u + n, Step::Insert(p)));
        deletes.chain(updates).chain(inserts).collect()
    }

    /// Las sentencias con los valores escritos, en el orden de ejecución. `default_values`: cómo escribe el
    /// motor una fila sin columnas (`DEFAULT VALUES`, o `() VALUES ()` en MySQL).
    pub fn statements(
        &self,
        table_ref: &str,
        req: &UpdateRowsRequest,
        default_values: &str,
        ident: impl Fn(&str) -> String,
        literal: impl Fn(&str) -> String,
    ) -> Vec<String> {
        let deletes = self.deletes.iter().zip(&req.deletes).map(|(k, d)| {
            format!("DELETE FROM {table_ref}\nWHERE {};", shown_conditions(k, &d.key, &ident, &literal))
        });
        let updates = self.updates.iter().zip(&req.rows).map(|(p, r)| shown_statement(table_ref, p, &r.key, &ident, &literal));
        let inserts = self.inserts.iter().map(|p| {
            if p.values.is_empty() {
                return format!("INSERT INTO {table_ref} {default_values};");
            }
            let cols: Vec<String> = p.values.iter().map(|(c, _)| ident(c)).collect();
            let vals: Vec<String> = p.values.iter().map(|(_, v)| v.as_deref().map(&literal).unwrap_or_else(|| "NULL".into())).collect();
            format!("INSERT INTO {table_ref} ({})\nVALUES ({});", cols.join(", "), vals.join(", "))
        });
        deletes.chain(updates).chain(inserts).collect()
    }
}

fn rows_blocked(access: &TableAccess, denied: Text) -> AppError {
    let message = match access.reason {
        Some(r) if r != AccessReason::NoPrivileges => r.message(),
        _ => denied,
    };
    AppError::new(message).with_code("READ_ONLY")
}

fn insert_plan(row: &NewRow, table: &EditableTable) -> Result<InsertPlan, AppError> {
    for (name, value) in &row.values {
        let Some(col) = table.column(name) else {
            return Err(invalid(t!("editing.theColumnNoLongerExistsIn", name = name)));
        };
        if !col.insertable() {
            return Err(invalid(t!("editing.theColumnCantBeFilledIn", name = name)).with_code("READ_ONLY"));
        }
        if matches!(value, Value::Array(_) | Value::Object(_)) {
            return Err(invalid(t!("editing.theValueOfMustBeText", name = name)));
        }
    }
    let values = table.columns.iter().filter_map(|c| row.values.get(&c.name).map(|v| (c.name.clone(), as_text(v)))).collect();
    Ok(InsertPlan { values })
}

fn delete_plan(key: &serde_json::Map<String, Value>, table: &EditableTable) -> Result<DeletePlan, AppError> {
    table
        .key_columns()
        .map(|col| key.get(&col.name).and_then(as_text).map(|v| (col.name.clone(), v)).ok_or_else(|| invalid(t!("editing.theValueOfTheKeyIs", name = col.name))))
        .collect()
}

/// Valida la petición entera (el error lleva la posición de lo que falla, ver `Batch::steps`). Una misma
/// fila no puede ir dos veces, ni editarse y borrarse a la vez.
pub fn batch(req: &UpdateRowsRequest, table: &EditableTable, access: &TableAccess) -> Result<Batch, AppError> {
    if req.rows.is_empty() && req.inserts.is_empty() && req.deletes.is_empty() {
        return Err(invalid(t!("editing.thereAreNoChangesToSave")));
    }
    if !req.rows.is_empty() {
        ensure_editable(access)?;
    }
    if !req.inserts.is_empty() && !access.can_insert {
        return Err(rows_blocked(access, t!("editing.cantAddRows")).with_row(req.rows.len()));
    }
    if !req.deletes.is_empty() && !access.can_delete {
        return Err(rows_blocked(access, t!("editing.cantDeleteRows")).with_row(req.rows.len() + req.inserts.len()));
    }
    let mut seen = HashSet::new();
    let mut out = Batch::default();
    for (i, row) in req.rows.iter().enumerate() {
        let p = plan(row, table, access).map_err(|e| e.with_row(i))?;
        if !seen.insert(p.key.clone()) {
            return Err(invalid(t!("editing.theSameRowAppearsTwiceIn")).with_row(i));
        }
        out.updates.push(p);
    }
    for (i, row) in req.inserts.iter().enumerate() {
        out.inserts.push(insert_plan(row, table).map_err(|e| e.with_row(req.rows.len() + i))?);
    }
    for (i, row) in req.deletes.iter().enumerate() {
        let at = req.rows.len() + req.inserts.len() + i;
        let key = delete_plan(&row.key, table).map_err(|e| e.with_row(at))?;
        if !seen.insert(key.clone()) {
            return Err(invalid(t!("editing.theSameRowCantBeEdited")).with_row(at));
        }
        out.deletes.push(key);
    }
    Ok(out)
}

/// Igualdad de valores tal como los muestra la tabla. Los números se comparan por valor (el frontend
/// devuelve `1` lo que el backend leyó como `1.0`).
pub fn same_value(a: &Value, b: &Value) -> bool {
    match (a, b) {
        (Value::Number(x), Value::Number(y)) => match (x.as_i64(), y.as_i64(), x.as_u64(), y.as_u64()) {
            (Some(x), Some(y), _, _) => x == y,
            (_, _, Some(x), Some(y)) => x == y,
            _ => x.as_f64() == y.as_f64(),
        },
        (Value::Array(x), Value::Array(y)) => x.len() == y.len() && x.iter().zip(y).all(|(a, b)| same_value(a, b)),
        (Value::Object(x), Value::Object(y)) => x.len() == y.len() && x.iter().all(|(k, v)| y.get(k).is_some_and(|w| same_value(v, w))),
        _ => a == b,
    }
}

fn shown(v: &Value) -> String {
    match v {
        Value::Null => "NULL".into(),
        Value::String(s) => tr!("editing.text", s = s),
        other => other.to_string(),
    }
}

/// Comprueba la fila bloqueada contra lo que vio el usuario. `rows`: filas que devolvió la búsqueda por clave.
pub fn check_current(plan: &Plan, columns: &[String], rows: &[Vec<Value>]) -> Result<(), AppError> {
    let row = match rows {
        [] => {
            return Err(AppError::new(t!("editing.theRowNoLongerExistsSomeone")).with_code("ROW_NOT_FOUND"))
        }
        [row] => row,
        _ => return Err(AppError::new(t!("editing.theKeyDoesntIdentifyASingle2")).with_code("ROW_NOT_UNIQUE")),
    };
    for (name, expected) in &plan.original {
        let Some(i) = columns.iter().position(|c| c == name) else {
            return Err(invalid(t!("editing.theColumnNoLongerExistsIn", name = name)));
        };
        if !same_value(&row[i], expected) {
            return Err(AppError::new(t!("editing.theRowChangedSinceYouLoaded", name = name, current = shown(&row[i]))).with_code("CONFLICT"));
        }
    }
    Ok(())
}

/// Error si el DELETE no borró exactamente una fila (se deshace la transacción).
pub fn check_deleted(count: usize) -> Result<(), AppError> {
    match count {
        1 => Ok(()),
        0 => Err(AppError::new(t!("editing.theRowNoLongerExistsSomeone")).with_code("ROW_NOT_FOUND")),
        _ => Err(AppError::new(t!("editing.theKeyDoesntIdentifyASingle")).with_code("ROW_NOT_UNIQUE")),
    }
}

/// Error si el INSERT no añadió exactamente una fila.
pub fn check_inserted(count: usize) -> Result<(), AppError> {
    if count == 1 {
        Ok(())
    } else {
        Err(AppError::new(t!("editing.theDatabaseDidntAddTheRow")).with_code("ROW_NOT_UNIQUE"))
    }
}

/// Error si la sentencia no tocó exactamente una fila (se deshace la transacción).
pub fn check_updated(count: usize) -> Result<(), AppError> {
    match count {
        1 => Ok(()),
        0 => Err(AppError::new(t!("editing.couldntReadTheRowAfterSaving")).with_code("ROW_NOT_FOUND")),
        _ => Err(AppError::new(t!("editing.theChangeAffectedMoreThanOne")).with_code("ROW_NOT_UNIQUE")),
    }
}

/// `a = 5 AND b = 'x'` con los valores de la clave: los números sin comillas.
fn shown_conditions(
    key: &[(String, String)],
    key_values: &serde_json::Map<String, Value>,
    ident: &impl Fn(&str) -> String,
    literal: &impl Fn(&str) -> String,
) -> String {
    key.iter()
        .map(|(c, v)| {
            let value = match key_values.get(c) {
                Some(Value::Number(_)) => v.clone(),
                _ => literal(v),
            };
            format!("{} = {value}", ident(c))
        })
        .collect::<Vec<_>>()
        .join(" AND ")
}

/// La sentencia con los valores escritos, para mostrar y para el historial (la que se ejecuta lleva parámetros).
pub fn shown_statement(
    table_ref: &str,
    plan: &Plan,
    key_values: &serde_json::Map<String, Value>,
    ident: impl Fn(&str) -> String,
    literal: impl Fn(&str) -> String,
) -> String {
    let set: Vec<String> = plan
        .set
        .iter()
        .map(|(c, v)| format!("{} = {}", ident(c), v.as_deref().map(&literal).unwrap_or_else(|| "NULL".into())))
        .collect();
    format!("UPDATE {table_ref}\nSET {}\nWHERE {};", set.join(",\n    "), shown_conditions(&plan.key, key_values, &ident, &literal))
}
