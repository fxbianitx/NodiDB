//! Biblioteca de consultas guardadas, en la base local.

pub mod dtos;

use crate::modules::connections::dtos::now_iso;
use crate::modules::shared::errors::AppError;
use crate::modules::shared::ports::SavedQueryRepository;
use crate::modules::shared::i18n::{t, Text};
use dtos::{SavedQuery, SavedQueryPatch};

pub struct SavedQueries<'a> {
    pub repo: &'a dyn SavedQueryRepository,
}

fn required(value: Option<String>, missing: Text) -> Result<String, AppError> {
    value
        .map(|v| v.trim().to_string())
        .filter(|v| !v.is_empty())
        .ok_or_else(|| AppError::new(missing).with_code("VALIDATION"))
}

impl SavedQueries<'_> {
    pub fn list(&self) -> Result<Vec<SavedQuery>, AppError> {
        self.repo.list()
    }

    /// Sin `id` crea; con `id` cambia solo los campos que llegan.
    pub fn save(&self, id: Option<&str>, patch: SavedQueryPatch) -> Result<SavedQuery, AppError> {
        let now = now_iso();
        let saved = match id {
            Some(id) => {
                let prev = self
                    .repo
                    .find(id)?
                    .ok_or_else(|| AppError::new(t!("library.theSavedQueryNoLongerExists")).with_code("NOT_FOUND"))?;
                if patch.expected_sql.is_some_and(|sql| sql != prev.sql) {
                    return Err(AppError::new(t!("library.theSavedQueryChanged")).with_code("SAVED_QUERY_CHANGED"));
                }
                SavedQuery {
                    name: match patch.name {
                        Some(n) => required(Some(n), t!("library.queryNameMissing"))?,
                        None => prev.name,
                    },
                    description: patch.description.or(prev.description),
                    sql: patch.sql.unwrap_or(prev.sql),
                    folder: match patch.folder {
                        Some(f) => required(Some(f), t!("library.queryFolderMissing"))?,
                        None => prev.folder,
                    },
                    connection_id: patch.connection_id.or(prev.connection_id),
                    updated_at: now,
                    ..prev
                }
            }
            None => SavedQuery {
                id: uuid::Uuid::new_v4().to_string(),
                name: required(patch.name, t!("library.queryNameMissing"))?,
                description: patch.description.filter(|d| !d.trim().is_empty()),
                sql: patch.sql.ok_or_else(|| AppError::new(t!("library.theQuerysSqlIsMissing")).with_code("VALIDATION"))?,
                folder: required(patch.folder, t!("library.queryFolderMissing"))?,
                connection_id: patch.connection_id.filter(|c| !c.is_empty()),
                created_at: now.clone(),
                updated_at: now,
            },
        };
        self.repo.upsert(&saved)?;
        Ok(saved)
    }

    pub fn delete(&self, id: &str) -> Result<(), AppError> {
        self.repo.delete(id)
    }

    /// Trae las que la app guardaba antes en la ventana (localStorage). Las que ya existen se ignoran.
    pub fn import(&self, queries: &[SavedQuery]) -> Result<usize, AppError> {
        queries.iter().try_fold(0, |n, q| Ok(n + usize::from(self.repo.insert_if_missing(q)?)))
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::infrastructure::storage::{LocalDatabase, SqliteSavedQueryRepository};

    fn patch(name: &str, sql: &str, folder: &str) -> SavedQueryPatch {
        SavedQueryPatch { name: Some(name.into()), sql: Some(sql.into()), folder: Some(folder.into()), ..Default::default() }
    }

    #[test]
    fn crea_edita_parcialmente_y_borra() {
        let repo = SqliteSavedQueryRepository::new(LocalDatabase::in_memory());
        let s = SavedQueries { repo: &repo };
        let mut p = patch("Ventas", "select 1", "Reportes");
        p.connection_id = Some("c1".into());
        let q = s.save(None, p).unwrap();
        assert_eq!((q.name.as_str(), q.connection_id.as_deref()), ("Ventas", Some("c1")));

        // Cambiar solo la carpeta conserva el resto.
        let moved = s.save(Some(&q.id), SavedQueryPatch { folder: Some("Soporte".into()), ..Default::default() }).unwrap();
        assert_eq!((moved.folder.as_str(), moved.sql.as_str(), moved.created_at.as_str()), ("Soporte", "select 1", q.created_at.as_str()));
        assert_eq!(s.list().unwrap(), vec![moved.clone()]);

        // Otra ventana la guardó entretanto: no se pisa salvo que se diga.
        let from = |sql: &str, expected: Option<&str>| SavedQueryPatch { sql: Some(sql.into()), expected_sql: expected.map(Into::into), ..Default::default() };
        s.save(Some(&q.id), from("select 2", Some("select 1"))).unwrap();
        assert_eq!(s.save(Some(&q.id), from("select 3", Some("select 1"))).err().unwrap().code.as_deref(), Some("SAVED_QUERY_CHANGED"));
        let moved = s.save(Some(&q.id), from("select 3", None)).unwrap();
        assert_eq!(moved.sql, "select 3");

        assert_eq!(s.save(None, patch("  ", "x", "y")).err().unwrap().code.as_deref(), Some("VALIDATION"));
        assert_eq!(s.save(Some("nada"), SavedQueryPatch::default()).err().unwrap().code.as_deref(), Some("NOT_FOUND"));

        assert_eq!(s.import(&[moved.clone()]).unwrap(), 0);
        s.delete(&q.id).unwrap();
        assert!(s.list().unwrap().is_empty());
    }
}
