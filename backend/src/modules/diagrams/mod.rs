//! Diagramas ER: los guardados con nombre y las posiciones manuales del diagrama de cada esquema.

pub mod dtos;

use serde_json::{Map, Value};

use crate::modules::connections::dtos::now_iso;
use crate::modules::shared::errors::AppError;
use crate::modules::shared::ports::DiagramRepository;
use crate::modules::shared::i18n::{t, Text};
use dtos::{ErLayout, SavedDiagram};

pub struct Diagrams<'a> {
    pub repo: &'a dyn DiagramRepository,
}

/// Campos que fija el backend: no se aceptan en borradores ni cambios.
const OWN_FIELDS: [&str; 3] = ["id", "createdAt", "updatedAt"];

fn invalid(msg: impl Into<Text>) -> AppError {
    AppError::new(msg).with_code("VALIDATION")
}

fn not_found() -> AppError {
    AppError::new(t!("library.theDiagramNoLongerExists")).with_code("NOT_FOUND")
}

impl Diagrams<'_> {
    /// Los editados más recientemente primero.
    pub fn list(&self) -> Result<Vec<SavedDiagram>, AppError> {
        self.repo.list()
    }

    pub fn get(&self, id: &str) -> Result<SavedDiagram, AppError> {
        self.repo.find(id)?.ok_or_else(not_found)
    }

    pub fn create(&self, mut draft: Map<String, Value>) -> Result<SavedDiagram, AppError> {
        for f in OWN_FIELDS {
            draft.remove(f);
        }
        let now = now_iso();
        draft.insert("id".into(), Value::String(uuid::Uuid::new_v4().to_string()));
        draft.insert("createdAt".into(), Value::String(now.clone()));
        draft.insert("updatedAt".into(), Value::String(now));
        let d = self.parse(draft)?;
        self.repo.upsert(&d)?;
        Ok(d)
    }

    /// Cambia solo los campos de `patch` (nivel superior); el resto se conserva.
    pub fn update(&self, id: &str, patch: Map<String, Value>) -> Result<SavedDiagram, AppError> {
        let prev = self.get(id)?;
        let Value::Object(mut merged) = serde_json::to_value(&prev)? else { unreachable!("un struct se serializa como objeto") };
        for (k, v) in patch.into_iter().filter(|(k, _)| !OWN_FIELDS.contains(&k.as_str())) {
            merged.insert(k, v);
        }
        merged.insert("updatedAt".into(), Value::String(now_iso()));
        let d = self.parse(merged)?;
        self.repo.upsert(&d)?;
        Ok(d)
    }

    pub fn delete(&self, id: &str) -> Result<(), AppError> {
        self.repo.delete(id)
    }

    fn parse(&self, data: Map<String, Value>) -> Result<SavedDiagram, AppError> {
        let d: SavedDiagram = serde_json::from_value(Value::Object(data)).map_err(|e| invalid(t!("library.invalidDiagram", e = e)))?;
        if d.name.trim().is_empty() {
            return Err(invalid(t!("library.theDiagramNameIsMissing")));
        }
        Ok(d)
    }

    pub fn layout(&self, connection_id: &str, database: &str, schema: &str) -> Result<Option<Value>, AppError> {
        self.repo.layout(connection_id, database, schema)
    }

    /// `None` borra las posiciones («Reorganizar»).
    pub fn save_layout(&self, connection_id: &str, database: &str, schema: &str, positions: Option<Value>) -> Result<(), AppError> {
        match positions {
            Some(p) => self.repo.set_layout(&ErLayout {
                connection_id: connection_id.into(),
                database: database.into(),
                schema: schema.into(),
                positions: p,
            }),
            None => self.repo.delete_layout(connection_id, database, schema),
        }
    }

    /// Trae lo que la app guardaba antes en la ventana (localStorage). Lo que ya existe se conserva.
    pub fn import(&self, diagrams: &[SavedDiagram], layouts: &[ErLayout]) -> Result<usize, AppError> {
        let mut n = 0;
        for d in diagrams {
            n += usize::from(self.repo.insert_if_missing(d)?);
        }
        for l in layouts {
            if self.repo.layout(&l.connection_id, &l.database, &l.schema)?.is_none() {
                self.repo.set_layout(l)?;
                n += 1;
            }
        }
        Ok(n)
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::infrastructure::storage::{LocalDatabase, SqliteDiagramRepository};
    use serde_json::json;

    fn obj(v: Value) -> Map<String, Value> {
        v.as_object().unwrap().clone()
    }

    #[test]
    fn crea_edita_conserva_lo_del_dibujo_y_borra() {
        let repo = SqliteDiagramRepository::new(LocalDatabase::in_memory());
        let d = Diagrams { repo: &repo };
        let draft = json!({
            "name": "Ventas", "connectionId": "c1", "database": "tienda", "schema": "public",
            "tables": ["public.orders"], "positions": { "public.orders": { "x": 1, "y": 2 } },
            "view": { "mode": "keys" }, "id": "intento-de-id"
        });
        let created = d.create(obj(draft)).unwrap();
        assert_ne!(created.id, "intento-de-id");
        assert_eq!(created.rest["view"], json!({ "mode": "keys" }));

        // Cambiar el nombre no toca posiciones ni vista.
        let renamed = d.update(&created.id, obj(json!({ "name": "Pedidos", "createdAt": "x" }))).unwrap();
        assert_eq!((renamed.name.as_str(), renamed.created_at.as_str()), ("Pedidos", created.created_at.as_str()));
        assert_eq!(renamed.rest["positions"], created.rest["positions"]);
        assert_eq!(serde_json::to_value(&d.get(&created.id).unwrap()).unwrap()["tables"], json!(["public.orders"]));

        assert_eq!(d.create(obj(json!({ "name": "Sin conexión" }))).err().unwrap().code.as_deref(), Some("VALIDATION"));
        assert_eq!(d.import(&[renamed.clone()], &[]).unwrap(), 0);
        d.delete(&created.id).unwrap();
        assert_eq!(d.get(&created.id).err().unwrap().code.as_deref(), Some("NOT_FOUND"));
    }

    #[test]
    fn posiciones_por_esquema() {
        let repo = SqliteDiagramRepository::new(LocalDatabase::in_memory());
        let d = Diagrams { repo: &repo };
        assert_eq!(d.layout("c1", "tienda", "public").unwrap(), None);
        d.save_layout("c1", "tienda", "public", Some(json!({ "public.a": { "x": 1, "y": 1 } }))).unwrap();
        d.save_layout("c1", "tienda", "public", Some(json!({ "public.a": { "x": 5, "y": 1 } }))).unwrap();
        assert_eq!(d.layout("c1", "tienda", "public").unwrap(), Some(json!({ "public.a": { "x": 5, "y": 1 } })));
        assert_eq!(d.layout("c1", "otra", "public").unwrap(), None);

        // Importar no pisa lo que ya hay.
        let old = ErLayout { connection_id: "c1".into(), database: "tienda".into(), schema: "public".into(), positions: json!({}) };
        assert_eq!(d.import(&[], &[old]).unwrap(), 0);
        d.save_layout("c1", "tienda", "public", None).unwrap();
        assert_eq!(d.layout("c1", "tienda", "public").unwrap(), None);
    }
}
