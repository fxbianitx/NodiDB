//! Antes de abrir ventanas: que la base local se pueda abrir. Si no, se explica (sin esto la app se cerraba sin decir
//! nada) y, si está dañada, se ofrece empezar con una nueva. El archivo dañado nunca se borra: se aparta.

use std::path::{Path, PathBuf};

use rfd::{MessageButtons, MessageDialog, MessageDialogResult, MessageLevel};

use super::{agents, LOCAL_DB_FILE};
use crate::infrastructure::storage::{language_file, LocalDatabase};
use crate::modules::shared::errors::AppError;
use crate::modules::shared::i18n::{set_language, tr};

/// false = no se puede abrir y la persona ya lo sabe: hay que terminar.
pub fn local_database_ready() -> bool {
    let Some(data) = agents::data_dir() else { return true };
    set_language(language_file::load(&data));
    let path = data.join(LOCAL_DB_FILE);
    loop {
        let e = match LocalDatabase::open(&path) {
            Ok(_) => return true,
            Err(e) => e,
        };
        if !LocalDatabase::is_damaged(&path) {
            explain(tr!("startup.cantOpen", path = path.display(), e = e.message), MessageButtons::Ok);
            return false;
        }
        let start_over = tr!("startup.startOver");
        let buttons = MessageButtons::OkCancelCustom(start_over.clone(), tr!("startup.quit"));
        let answer = explain(tr!("startup.damaged", path = path.display()), buttons);
        if !matches!(answer, MessageDialogResult::Ok) && answer != MessageDialogResult::Custom(start_over) {
            return false;
        }
        if let Err(e) = set_aside(&path) {
            explain(e.message, MessageButtons::Ok);
            return false;
        }
    }
}

fn explain(text: String, buttons: MessageButtons) -> MessageDialogResult {
    MessageDialog::new().set_level(MessageLevel::Error).set_title("NodiDB").set_description(text).set_buttons(buttons).show()
}

/// `nodidb.db` (y sus `-wal` y `-shm`) → `nodidb.db.damaged-<fecha>`.
fn set_aside(path: &Path) -> Result<(), AppError> {
    let stamp = chrono::Local::now().format("%Y%m%d-%H%M%S");
    for suffix in ["", "-wal", "-shm"] {
        let from = PathBuf::from(format!("{}{suffix}", path.display()));
        if from.exists() {
            let to = format!("{}.damaged-{stamp}{suffix}", path.display());
            std::fs::rename(&from, to).map_err(|e| AppError::new(crate::modules::shared::i18n::t!("startup.cantSetAside", path = from.display(), e = e)))?;
        }
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn aparta_la_base_danada_sin_borrarla() {
        let dir = std::env::temp_dir().join(format!("nodidb-start-{}", uuid::Uuid::new_v4().simple()));
        std::fs::create_dir_all(&dir).unwrap();
        let path = dir.join(LOCAL_DB_FILE);
        std::fs::write(&path, vec![7u8; 5000]).unwrap();
        assert!(LocalDatabase::open(&path).is_err() && LocalDatabase::is_damaged(&path));
        set_aside(&path).unwrap();
        assert!(LocalDatabase::open(&path).is_ok() && !LocalDatabase::is_damaged(&path));
        let kept = std::fs::read_dir(&dir).unwrap().flatten().find(|f| f.file_name().to_string_lossy().contains("damaged")).unwrap();
        assert_eq!(std::fs::read(kept.path()).unwrap(), vec![7u8; 5000]);
        let _ = std::fs::remove_dir_all(dir);
    }

    #[test]
    fn sin_permiso_no_es_una_base_danada() {
        assert!(!LocalDatabase::is_damaged(Path::new("/no/existe/nodidb.db")));
    }
}
