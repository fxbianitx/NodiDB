//! Contrato con `frontend/src/app/modules/er-diagram/types/er.types.ts` (`SavedDiagram`, `ErPositions`).
//! Lo que solo entiende el dibujo (tablas incluidas, posiciones, vista, zoom) viaja tal cual en `rest`:
//! el backend no necesita interpretarlo.

use serde::{Deserialize, Serialize};
use serde_json::{Map, Value};

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct SavedDiagram {
    pub id: String,
    pub name: String,
    pub connection_id: String,
    pub database: String,
    pub schema: String,
    pub created_at: String,
    pub updated_at: String,
    /// `tables`, `positions`, `view`, `viewport`…
    #[serde(flatten)]
    pub rest: Map<String, Value>,
}

/// Posiciones manuales del diagrama de un esquema (`{ "schema.tabla": { x, y } }`).
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct ErLayout {
    pub connection_id: String,
    pub database: String,
    pub schema: String,
    pub positions: Value,
}
