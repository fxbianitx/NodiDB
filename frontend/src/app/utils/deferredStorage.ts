/**
 * localStorage con escritura diferida. Los stores persistidos (pestañas, SQL, cursor, tamaños de paneles)
 * cambian con cada tecla o cada fotograma de un arrastre; escribir y serializar en cada cambio bloquea el hilo
 * principal. Aquí cada clave guarda solo su último valor y se escribe tras `DELAY_MS` sin cambios, como mucho
 * `MAX_WAIT_MS` después del primero (quien escribe sin pausas también guarda) o al ocultar/cerrar la ventana.
 * Las lecturas ven lo pendiente, así que nadie lee un valor viejo.
 */
const DELAY_MS = 400
const MAX_WAIT_MS = 1000

const pending = new Map<string, string | null>() // null = borrar
let timer: ReturnType<typeof setTimeout> | undefined
/** Cuándo llegó el primer cambio que sigue sin escribirse. */
let since = 0

function write(key: string, value: string | null): void {
  try {
    if (value === null) localStorage.removeItem(key)
    else localStorage.setItem(key, value)
  } catch {
    /* almacenamiento lleno o no disponible: se pierde solo este guardado */
  }
}

/** Escribe ya todo lo pendiente. */
export function flushDeferredStorage(): void {
  clearTimeout(timer)
  timer = undefined
  for (const [key, value] of pending) write(key, value)
  pending.clear()
}

function schedule(key: string, value: string | null): void {
  if (pending.size === 0) since = Date.now()
  pending.set(key, value)
  clearTimeout(timer)
  timer = setTimeout(flushDeferredStorage, Math.max(0, Math.min(DELAY_MS, since + MAX_WAIT_MS - Date.now())))
}

/** localStorage con escritura inmediata, pero sin lanzar si está lleno o no disponible (para stores de `persist`). */
export const safeLocalStorage = {
  getItem: (key: string): string | null => {
    try {
      return localStorage.getItem(key)
    } catch {
      return null
    }
  },
  setItem: (key: string, value: string): void => write(key, value),
  removeItem: (key: string): void => write(key, null),
}

export const deferredStorage = {
  getItem: (key: string): string | null => (pending.has(key) ? (pending.get(key) ?? null) : localStorage.getItem(key)),
  setItem: (key: string, value: string): void => schedule(key, value),
  removeItem: (key: string): void => schedule(key, null),
}

// Al cerrar u ocultar la ventana no se pierde lo último que se escribió.
if (typeof window !== 'undefined') {
  window.addEventListener('pagehide', flushDeferredStorage)
  window.addEventListener('beforeunload', flushDeferredStorage)
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') flushDeferredStorage()
  })
}
