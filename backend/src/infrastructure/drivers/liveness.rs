//! ¿Sigue viva una conexión que llevaba un rato sin usarse? Tras suspender el equipo o cambiar de red (wifi, VPN), el
//! sistema puede tardar minutos en darse cuenta de que murió, y la consulta se quedaría esperando todo ese tiempo.
//! Antes de reutilizarla se le hace una pregunta corta con tiempo límite; si no contesta, se abre otra.

use std::future::Future;
use std::sync::{Arc, Mutex};
use std::time::{Duration, Instant, SystemTime};

/// Sin usarse más de esto, se comprueba.
const CHECK_AFTER: Duration = Duration::from_secs(2);
/// Lo que se espera la respuesta.
pub const CHECK_TIMEOUT: Duration = Duration::from_secs(4);
/// Tras cancelar, lo que se espera a que la consulta termine en el servidor antes de cerrar la conexión sin más.
pub const CANCEL_GRACE: Duration = Duration::from_secs(10);
/// Cada cuánto se repite la orden de parar mientras la consulta siga.
const STOP_AGAIN: Duration = Duration::from_millis(250);

/// Pide parar `job` con `stop` y espera a que acabe, como mucho `CANCEL_GRACE` (`None`: no llegó a acabar). La orden se repite
/// porque solo afecta a lo que esté corriendo: si llega entre dos sentencias del mismo trabajo, el servidor la ignora.
pub async fn stopped<T, S: Future<Output = ()>>(job: impl Future<Output = T>, stop: impl Fn() -> S) -> Option<T> {
    tokio::pin!(job);
    tokio::time::timeout(CANCEL_GRACE, async {
        loop {
            stop().await;
            tokio::select! {
                r = &mut job => return r,
                _ = tokio::time::sleep(STOP_AGAIN) => {}
            }
        }
    })
    .await
    .ok()
}
/// Diferencia entre los dos relojes a partir de la cual el equipo estuvo suspendido.
const SLEPT: Duration = Duration::from_secs(3);

/// Qué hacer con una conexión del pool.
#[derive(Debug, PartialEq)]
pub enum Health {
    Fresh,
    Check,
    /// Se dejó de usar antes que otra que ya no contestó: no vale la pena preguntarle.
    Dead,
}

/// Uno por sesión: lo comparten todas sus conexiones.
pub struct Pulse(Mutex<State>);

struct State {
    /// Los dos relojes a la vez: `Instant` no cuenta el tiempo suspendido y `SystemTime` sí.
    clocks: (Instant, SystemTime),
    slept_at: Option<Instant>,
    silent_at: Option<Instant>,
}

impl Default for Pulse {
    fn default() -> Self {
        Self(Mutex::new(State { clocks: (Instant::now(), SystemTime::now()), slept_at: None, silent_at: None }))
    }
}

impl Pulse {
    pub fn health(&self, idle: Duration) -> Health {
        let mut s = self.0.lock().unwrap_or_else(|e| e.into_inner());
        let awake = s.clocks.0.elapsed();
        // Si alguien atrasa el reloj, `elapsed` falla: ante la duda, se comprueba.
        let real = s.clocks.1.elapsed().unwrap_or(awake + SLEPT);
        if real.saturating_sub(awake) >= SLEPT {
            s.slept_at = Some(Instant::now());
        }
        s.clocks = (Instant::now(), SystemTime::now());
        let before = |at: Option<Instant>| at.is_some_and(|at| idle >= at.elapsed());
        if before(s.silent_at) {
            Health::Dead
        } else if idle >= CHECK_AFTER || before(s.slept_at) {
            Health::Check
        } else {
            Health::Fresh
        }
    }

    /// Una conexión dejó de contestar: las que llevan sin usarse desde antes tampoco lo harán.
    pub fn silent(&self) {
        self.0.lock().unwrap_or_else(|e| e.into_inner()).silent_at = Some(Instant::now());
    }

    /// ¿Se puede usar una conexión que lleva `idle` parada? `ping` le pregunta algo corto.
    pub async fn usable<T, E>(&self, idle: Duration, ping: impl Future<Output = Result<T, E>>) -> bool {
        match self.health(idle) {
            Health::Fresh => true,
            Health::Dead => false,
            Health::Check => match tokio::time::timeout(CHECK_TIMEOUT, ping).await {
                Ok(answer) => answer.is_ok(),
                Err(_) => {
                    self.silent();
                    false
                }
            },
        }
    }
}

type Build = Box<dyn Fn() -> reqwest::Result<reqwest::Client> + Send + Sync>;

/// Cliente HTTP de los motores que van por HTTP. Reutiliza la conexión mientras se usa seguido; tras un rato (o si no
/// contestó) empieza con un cliente nuevo, que no arrastra conexiones muertas.
#[derive(Clone)]
pub struct Http(Arc<HttpState>);

struct HttpState {
    build: Build,
    pulse: Pulse,
    current: Mutex<(reqwest::Client, Instant)>,
}

impl Http {
    pub fn new(build: impl Fn() -> reqwest::Result<reqwest::Client> + Send + Sync + 'static) -> reqwest::Result<Self> {
        let client = build()?;
        Ok(Self(Arc::new(HttpState { build: Box::new(build), pulse: Pulse::default(), current: Mutex::new((client, Instant::now())) })))
    }

    pub fn client(&self) -> reqwest::Client {
        let mut current = self.0.current.lock().unwrap_or_else(|e| e.into_inner());
        if self.0.pulse.health(current.1.elapsed()) != Health::Fresh {
            if let Ok(fresh) = (self.0.build)() {
                current.0 = fresh;
            }
        }
        current.1 = Instant::now();
        current.0.clone()
    }

    /// Se agotó el tiempo: la próxima petición no reutiliza la conexión.
    pub fn silent(&self) {
        self.0.pulse.silent();
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn que_conexiones_se_comprueban() {
        let p = Pulse::default();
        assert_eq!(p.health(Duration::ZERO), Health::Fresh);
        assert_eq!(p.health(CHECK_AFTER), Health::Check);
        // El equipo estuvo suspendido una hora: ni la recién usada se da por buena.
        p.0.lock().unwrap().clocks.1 -= Duration::from_secs(3600);
        assert_eq!(p.health(Duration::from_millis(1)), Health::Check);
        // Una no contestó: las paradas desde antes, fuera; una abierta después, bien.
        std::thread::sleep(Duration::from_millis(20));
        p.silent();
        std::thread::sleep(Duration::from_millis(20));
        assert_eq!(p.health(Duration::from_millis(40)), Health::Dead);
        assert_eq!(p.health(Duration::from_millis(1)), Health::Fresh);
    }

    #[tokio::test]
    async fn sin_respuesta_no_se_espera_para_siempre() {
        let p = Pulse::default();
        assert!(!p.usable(Duration::from_secs(60), std::future::pending::<Result<(), ()>>()).await);
        assert_eq!(p.health(Duration::from_secs(60)), Health::Dead);
        assert!(p.usable(Duration::ZERO, async { Err::<(), ()>(()) }).await, "recién usada: no se pregunta");
    }
}
