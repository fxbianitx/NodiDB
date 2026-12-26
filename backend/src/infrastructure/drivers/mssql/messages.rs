//! Mensajes del servidor (`PRINT`, `RAISERROR` de aviso, advertencias). El cliente (`tiberius`) no los entrega: solo los
//! escribe en su registro, y de ahí se recogen, únicamente mientras corre la consulta que los produce.

use std::fmt::Debug;
use std::sync::{Arc, Mutex};

use tracing::field::{Field, Visit};
use tracing::level_filters::LevelFilter;
use tracing::span::{Attributes, Id, Record};
use tracing::{Event, Level, Metadata, Subscriber};

/// Dónde los escribe `tiberius` 0.13.0. La línea los separa de los demás apuntes («Database change…»). Si al actualizar
/// el cliente cambia, los mensajes dejan de verse y falla la prueba `print_y_avisos`.
const TARGET: &str = "tiberius::tds::stream::token";
const LINE: u32 = 405;
/// Avisos de rutina al cambiar de base o de idioma: no dicen nada útil.
const ROUTINE: [&str; 2] = ["Changed database context to ", "Changed language setting to "];

#[derive(Clone, Default)]
pub struct Mailbox(Arc<Mutex<Vec<String>>>);

impl Mailbox {
    /// Los que han llegado desde la última vez.
    pub fn take(&self) -> Vec<String> {
        std::mem::take(&mut *self.0.lock().unwrap_or_else(|e| e.into_inner()))
    }
}

impl Subscriber for Mailbox {
    fn enabled(&self, m: &Metadata<'_>) -> bool {
        m.target() == TARGET && m.line() == Some(LINE) && *m.level() == Level::DEBUG
    }

    fn max_level_hint(&self) -> Option<LevelFilter> {
        Some(LevelFilter::DEBUG)
    }

    fn event(&self, event: &Event<'_>) {
        let mut text = Text(String::new());
        event.record(&mut text);
        if !text.0.is_empty() && !ROUTINE.iter().any(|r| text.0.starts_with(r)) {
            self.0.lock().unwrap_or_else(|e| e.into_inner()).push(text.0);
        }
    }

    fn new_span(&self, _: &Attributes<'_>) -> Id {
        Id::from_u64(1)
    }

    fn record(&self, _: &Id, _: &Record<'_>) {}
    fn record_follows_from(&self, _: &Id, _: &Id) {}
    fn enter(&self, _: &Id) {}
    fn exit(&self, _: &Id) {}
}

struct Text(String);

impl Visit for Text {
    fn record_debug(&mut self, field: &Field, value: &dyn Debug) {
        if field.name() == "message" {
            self.0 = format!("{value:?}");
        }
    }
}
