//! Contrato con `frontend/src/app/modules/saved-queries/types/saved-query.types.ts`.

use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct SavedQuery {
    pub id: String,
    pub name: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub description: Option<String>,
    pub sql: String,
    pub folder: String,
    /// Conexión a la que se asoció al guardarla (opcional).
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub connection_id: Option<String>,
    pub created_at: String,
    pub updated_at: String,
}

/// Campos a crear o cambiar. Al crear son obligatorios `name`, `sql` y `folder`; al editar solo cambia lo que llega.
#[derive(Debug, Clone, Default, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SavedQueryPatch {
    pub name: Option<String>,
    pub description: Option<String>,
    pub sql: Option<String>,
    pub folder: Option<String>,
    pub connection_id: Option<String>,
    /// El SQL que tenía al abrirla: si ya es otro (se guardó desde otra ventana), no se pisa.
    pub expected_sql: Option<String>,
}
