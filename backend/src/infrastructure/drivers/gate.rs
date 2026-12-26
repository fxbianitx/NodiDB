//! Turno de un trabajo en una conexión compartida (SQLite, DuckDB). Interrumpir afecta a lo que esté corriendo en ella, así que
//! solo se hace si es el turno de ese trabajo: si aún espera, se retira sin tocar el del otro.

use std::future::Future;
use std::sync::Mutex;
use std::time::Duration;

/// Cada cuánto se repite la interrupción mientras el trabajo siga.
const AGAIN: Duration = Duration::from_millis(20);

#[derive(Default, PartialEq)]
enum Phase {
    #[default]
    Waiting,
    Running,
    Over,
}

#[derive(Default)]
pub struct Gate(Mutex<Phase>);

impl Gate {
    fn phase(&self) -> std::sync::MutexGuard<'_, Phase> {
        self.0.lock().unwrap_or_else(|e| e.into_inner())
    }

    /// Al conseguir la conexión. `false`: se retiró mientras esperaba, no hay que hacer nada.
    pub fn enter(&self) -> bool {
        let mut phase = self.phase();
        let go = *phase == Phase::Waiting;
        if go {
            *phase = Phase::Running;
        }
        go
    }

    /// Antes de soltar la conexión: desde aquí ya no se interrumpe.
    pub fn leave(&self) {
        *self.phase() = Phase::Over;
    }

    /// Para el trabajo. `true`: todavía esperaba, y ya no empezará.
    pub fn stop(&self, interrupt: impl FnOnce()) -> bool {
        let mut phase = self.phase();
        match *phase {
            Phase::Waiting => {
                *phase = Phase::Over;
                true
            }
            Phase::Running => {
                interrupt();
                false
            }
            Phase::Over => false,
        }
    }

    /// Espera a que acabe `job`, ya en marcha, interrumpiéndolo hasta que lo haga. Una sola vez no basta: si la interrupción cae
    /// entre dos sentencias, la siguiente empieza como si nada.
    pub async fn finish<J: Future + Unpin>(&self, mut job: J, interrupt: impl Fn()) -> J::Output {
        loop {
            tokio::select! {
                r = &mut job => return r,
                _ = tokio::time::sleep(AGAIN) => {
                    self.stop(&interrupt);
                }
            }
        }
    }
}

#[cfg(test)]
mod tests {
    use super::Gate;

    #[test]
    fn solo_interrumpe_su_turno() {
        let hits = std::cell::Cell::new(0);
        let hit = || hits.set(hits.get() + 1);
        let waiting = Gate::default();
        assert!(waiting.stop(hit) && !waiting.enter() && hits.get() == 0);
        let running = Gate::default();
        assert!(running.enter() && !running.stop(hit) && hits.get() == 1);
        running.leave();
        assert!(!running.stop(hit) && hits.get() == 1);
    }
}
