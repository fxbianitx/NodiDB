//! Salir de la app con filas editadas sin guardar.
//!
//! Cerrar una ventana ya pregunta (lo hace React). En macOS, «Salir» (⌘Q, el Dock o apagar el equipo) termina la app
//! sin cerrar las ventanas, así que nadie preguntaba y los cambios, que solo están en memoria, se perdían. Aquí se
//! apunta qué ventanas tienen algo sin guardar y, si hay alguna, se para la salida y se le pide que se cierre.

use std::collections::BTreeSet;
use std::sync::{Mutex, MutexGuard};

use tauri::{AppHandle, Manager, Window};

#[derive(Default)]
struct Pending {
    windows: BTreeSet<String>,
    /// Se pidió salir: al cerrarse la última ventana con cambios, la app termina.
    quitting: bool,
}

#[derive(Default)]
pub struct UnsavedWindows(Mutex<Pending>);

impl UnsavedWindows {
    fn lock(&self) -> MutexGuard<'_, Pending> {
        self.0.lock().unwrap_or_else(|e| e.into_inner())
    }

    /// La ventana lo dice al cambiar, y también al cancelar el cierre: eso anula la salida pendiente.
    pub fn set(&self, window: &str, unsaved: bool) {
        let mut p = self.lock();
        p.quitting = false;
        if unsaved {
            p.windows.insert(window.to_string());
        } else {
            p.windows.remove(window);
        }
    }

    pub fn any(&self) -> bool {
        !self.lock().windows.is_empty()
    }

    /// Ventanas a las que preguntar antes de salir (ninguna = se puede salir ya).
    #[cfg_attr(not(target_os = "macos"), allow(dead_code))]
    fn ask_to_quit(&self) -> Vec<String> {
        let mut p = self.lock();
        p.quitting = !p.windows.is_empty();
        p.windows.iter().cloned().collect()
    }

    /// Ventana cerrada. true = era la última con cambios y se había pedido salir.
    fn closed(&self, window: &str) -> bool {
        let mut p = self.lock();
        p.windows.remove(window);
        p.quitting && p.windows.is_empty()
    }
}

pub fn on_window_destroyed(window: &Window) {
    if window.state::<UnsavedWindows>().closed(window.label()) {
        window.app_handle().exit(0);
    }
}

#[cfg(not(target_os = "macos"))]
pub fn guard(_: &AppHandle) {}

/// Añade `applicationShouldTerminate:` al delegado de la app: es la única parada por la que pasan ⌘Q, el Dock y el
/// cierre de sesión, y Tauri no la ofrece.
#[cfg(target_os = "macos")]
pub fn guard(app: &AppHandle) {
    use std::sync::OnceLock;

    use objc2::ffi::{class_addMethod, object_getClass};
    use objc2::runtime::{AnyClass, AnyObject, Imp, Sel};
    use objc2::{class, msg_send, sel};

    static APP: OnceLock<AppHandle> = OnceLock::new();
    const TERMINATE_CANCEL: usize = 0;
    const TERMINATE_NOW: usize = 1;

    extern "C-unwind" fn should_terminate(_: &AnyObject, _: Sel, _: *mut AnyObject) -> usize {
        let Some(app) = APP.get() else { return TERMINATE_NOW };
        let ask = app.state::<UnsavedWindows>().ask_to_quit();
        for label in &ask {
            if let Some(w) = app.get_webview_window(label) {
                let _ = w.unminimize();
                let _ = w.set_focus();
                let _ = w.close();
            }
        }
        if ask.is_empty() { TERMINATE_NOW } else { TERMINATE_CANCEL }
    }

    if APP.set(app.clone()).is_err() {
        return;
    }
    // SAFETY: hilo principal (lo llama `setup`); la firma de la función es la de `applicationShouldTerminate:`
    // (NSUInteger, con self, _cmd y el objeto que lo pide). El delegado se vuelve a poner porque AppKit apunta qué
    // métodos tiene al asignarlo; no es nuestro y sigue vivo mientras tanto (lo retiene tao).
    unsafe {
        let ns_app: *mut AnyObject = msg_send![class!(NSApplication), sharedApplication];
        let delegate: *mut AnyObject = msg_send![ns_app, delegate];
        if delegate.is_null() {
            return;
        }
        let imp: Imp = std::mem::transmute::<extern "C-unwind" fn(&AnyObject, Sel, *mut AnyObject) -> usize, Imp>(should_terminate);
        let class = object_getClass(delegate) as *mut AnyClass;
        if class_addMethod(class, sel!(applicationShouldTerminate:), imp, c"Q@:@".as_ptr()).as_bool() {
            let none: *mut AnyObject = std::ptr::null_mut();
            let _: () = msg_send![ns_app, setDelegate: none];
            let _: () = msg_send![ns_app, setDelegate: delegate];
        }
    }
}

#[cfg(test)]
mod tests {
    use super::UnsavedWindows;

    #[test]
    fn pregunta_solo_si_hay_cambios_y_sale_al_cerrar_la_ultima() {
        let u = UnsavedWindows::default();
        assert!(u.ask_to_quit().is_empty());
        assert!(!u.closed("a"), "sin pedir salir, cerrar una ventana no termina la app");
        u.set("a", true);
        u.set("b", true);
        assert_eq!(u.ask_to_quit(), ["a", "b"]);
        assert!(!u.closed("a"));
        assert!(u.closed("b"));
    }

    #[test]
    fn cancelar_anula_la_salida() {
        let u = UnsavedWindows::default();
        u.set("a", true);
        u.ask_to_quit();
        u.set("a", true); // «Cancelar»
        assert!(!u.closed("a"));
        u.set("b", true);
        u.set("b", false);
        assert!(!u.any());
    }
}
