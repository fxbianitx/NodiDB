//! Contrato con `frontend/src/app/modules/table-viewer/types/editing.types.ts`.

use serde::{Deserialize, Serialize};
use serde_json::{Map, Value};

use crate::modules::query::dtos::ColumnMeta;
use crate::modules::shared::i18n::{t, Text};

/// Por qué no se puede escribir. El frontend lo traduce a un texto claro.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "snake_case")]
pub enum AccessReason {
    /// «Solo lectura» activado en la conexión.
    ReadOnlySetting,
    /// El servidor (o el usuario en él) solo admite lecturas: `read_only`, `default_transaction_read_only`…
    ReadOnlyServer,
    /// Réplica en espera (hot standby).
    Replica,
    /// El archivo SQLite no se puede escribir.
    ReadOnlyFile,
    /// Vista, vista materializada, tabla externa…
    NotATable,
    NoPrimaryKey,
    /// La clave primaria tiene un tipo que no se puede comparar por texto (binario, array…).
    UnsupportedKey,
    /// El usuario no tiene UPDATE en ninguna columna.
    NoPrivileges,
    /// El motor aún no admite edición.
    Unsupported,
}

impl AccessReason {
    pub fn message(self) -> Text {
        match self {
            Self::ReadOnlySetting => t!("editing.theConnectionIsInReadOnly"),
            Self::ReadOnlyServer => t!("editing.theServerOnlyAcceptsReadsFor"),
            Self::Replica => t!("editing.theServerIsAReadOnly"),
            Self::ReadOnlyFile => t!("editing.theDatabaseFileCantBeWritten"),
            Self::NotATable => t!("editing.onlyTablesCanBeEditedNot"),
            Self::NoPrimaryKey => t!("editing.theTableHasNoPrimaryKey"),
            Self::UnsupportedKey => t!("editing.thePrimaryKeyHasAType"),
            Self::NoPrivileges => t!("editing.yourUserIsntAllowedToChange"),
            Self::Unsupported => t!("editing.thisEngineDoesntSupportEditingYet"),
        }
    }
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ConnectionAccess {
    pub writable: bool,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub reason: Option<AccessReason>,
    /// Usuario con el que se ha iniciado sesión en el servidor (no aplica en SQLite).
    #[serde(skip_serializing_if = "Option::is_none")]
    pub user: Option<String>,
}

impl ConnectionAccess {
    pub fn writable(user: Option<String>) -> Self {
        Self { writable: true, reason: None, user }
    }

    pub fn blocked(reason: AccessReason, user: Option<String>) -> Self {
        Self { writable: false, reason: Some(reason), user }
    }
}

/// Qué editor usa la celda. Las fechas se escriben con el mismo formato con el que las muestra la tabla.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "snake_case")]
pub enum InputKind {
    Text,
    Number,
    Boolean,
    /// Valores fijos: ENUM, o un CHECK `columna IN (…)`.
    Enum,
    Date,
    Time,
    DateTime,
    /// Fecha y hora con zona (se muestra en UTC).
    DateTimeTz,
    Json,
}

/// Cómo se edita una columna.
#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ColumnEdit {
    pub name: String,
    pub input: InputKind,
    pub nullable: bool,
    /// Valores permitidos (solo `Enum`).
    #[serde(skip_serializing_if = "Option::is_none")]
    pub options: Option<Vec<String>>,
    /// Se puede dar su valor al añadir una fila (no generada, no IDENTITY de SQL Server, con permiso).
    pub insertable: bool,
    /// Si no se da al añadir una fila, la base pone su valor (DEFAULT, autoincremento, IDENTITY, generada).
    pub has_default: bool,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct TableAccess {
    pub editable: bool,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub reason: Option<AccessReason>,
    /// Columnas de la clave primaria, en orden.
    pub key_columns: Vec<String>,
    /// Columnas que no se pueden cambiar (generadas, binarias, sin permiso…).
    pub read_only_columns: Vec<String>,
    /// Editor de cada columna, en el orden de la tabla.
    pub columns: Vec<ColumnEdit>,
    /// Se pueden añadir filas (permiso INSERT) y borrarlas (permiso DELETE). Mismas condiciones de conexión,
    /// tipo de tabla y clave primaria que para editar.
    pub can_insert: bool,
    pub can_delete: bool,
}

impl TableAccess {
    pub fn blocked(reason: AccessReason) -> Self {
        Self {
            editable: false,
            reason: Some(reason),
            key_columns: Vec::new(),
            read_only_columns: Vec::new(),
            columns: Vec::new(),
            can_insert: false,
            can_delete: false,
        }
    }
}

/// Cambios de UNA fila. Los valores de `key` y `original` son los que mostró la tabla (los mismos JSON
/// que devolvió `get_table_data`); los de `changes`, texto escrito por el usuario o `null`.
#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct RowChange {
    pub key: Map<String, Value>,
    /// Valor que tenía cada columna cambiada al cargarla: si en la base ya es otro, no se guarda.
    pub original: Map<String, Value>,
    pub changes: Map<String, Value>,
}

/// Fila nueva: solo las columnas que el usuario rellenó (texto o `null`); el resto toma su valor por defecto.
#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct NewRow {
    pub values: Map<String, Value>,
}

/// Fila a borrar, por su clave primaria (los valores que mostró la tabla).
#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct RowDelete {
    pub key: Map<String, Value>,
}

/// Cambios de una tabla: filas editadas, nuevas y borradas. Se guardan todos o ninguno (una transacción),
/// en este orden: borrar, editar, añadir. Si algo falla, `row` en el error es su posición en la lista
/// `rows`, luego `inserts`, luego `deletes` (una sola numeración).
#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct UpdateRowsRequest {
    #[serde(default)]
    pub database: String,
    pub schema: String,
    pub table: String,
    #[serde(default)]
    pub rows: Vec<RowChange>,
    #[serde(default)]
    pub inserts: Vec<NewRow>,
    #[serde(default)]
    pub deletes: Vec<RowDelete>,
    /// Solo devuelve las sentencias, sin ejecutarlas (para confirmar en producción y para el historial).
    #[serde(default)]
    pub dry_run: bool,
}

/// Una fila tal como quedó en la base.
#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SavedRow {
    pub columns: Vec<ColumnMeta>,
    pub row: Vec<Value>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct UpdateRowsResult {
    /// Las sentencias con los valores escritos, una por fila y en el orden en que se ejecutan (borrar,
    /// editar, añadir), para mostrar y para el historial.
    pub statements: Vec<String>,
    /// Cada fila editada como quedó, en el orden de `rows` (vacío en `dry_run`).
    pub rows: Vec<SavedRow>,
    /// Filas añadidas y borradas (0 en `dry_run`).
    pub inserted: usize,
    pub deleted: usize,
    pub duration_ms: u64,
}
