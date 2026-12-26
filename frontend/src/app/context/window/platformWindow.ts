/**
 * Ventanas de la app. En escritorio (Tauri) cada ventana es un WebviewWindow; en el navegador
 * (desarrollo) es una pestaña nueva. Ambas comparten origen, así que comparten almacenamiento.
 */
import { detectPlatform } from '@/app/utils/platform'

const isTauri = (): boolean => typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window

const CONNECTION_PARAM = 'connection'

/**
 * Marco de las ventanas de escritorio: `mac` = semáforos de macOS sobre la barra propia; `custom` = Windows,
 * sin marco del sistema y con botones propios; `native` = Linux, con la barra del sistema; `none` = navegador.
 */
export type WindowChrome = 'mac' | 'custom' | 'native' | 'none'

export function windowChrome(): WindowChrome {
  if (!isTauri()) return 'none'
  const p = detectPlatform()
  return p === 'mac' ? 'mac' : p === 'windows' ? 'custom' : 'native'
}

/** URL de una ventana: con `?connection=<id>` abre directamente esa conexión. */
function windowUrl(connectionId?: string): string {
  const url = new URL(window.location.href)
  url.search = ''
  if (connectionId) url.searchParams.set(CONNECTION_PARAM, connectionId)
  return url.toString()
}

/** Abre una ventana nueva (vacía o con una conexión). */
export async function openAppWindow(connectionId?: string): Promise<void> {
  const url = windowUrl(connectionId)
  if (!isTauri()) {
    window.open(url, '_blank')
    return
  }
  const { WebviewWindow } = await import('@tauri-apps/api/webviewWindow')
  new WebviewWindow(`win-${Date.now()}`, {
    url,
    title: 'NodiDB',
    width: 1280,
    height: 820,
    minWidth: 900,
    minHeight: 560,
    // Igual que la ventana principal (backend/tauri.conf.json y tauri.windows.conf.json): en macOS, barra
    // integrada con los semáforos; en Windows, sin marco (la barra propia lleva minimizar/maximizar/cerrar).
    ...(windowChrome() === 'mac' ? { titleBarStyle: 'overlay' as const, hiddenTitle: true } : {}),
    ...(windowChrome() === 'custom' ? { decorations: false } : {}),
  })
}

/** Ventana principal (la que crea la app al arrancar): reparte lo que piden los agentes de IA. */
export async function isMainWindow(): Promise<boolean> {
  if (!isTauri()) return true
  const { getCurrentWindow } = await import('@tauri-apps/api/window')
  return getCurrentWindow().label === 'main'
}

/** Trae esta ventana al frente. */
export async function focusThisWindow(): Promise<void> {
  if (!isTauri()) {
    window.focus()
    return
  }
  const { getCurrentWindow } = await import('@tauri-apps/api/window')
  await getCurrentWindow().setFocus()
}

/** Conexión con la que se abrió esta ventana (parámetro de la URL). */
export const windowConnectionParam = (): string | null => new URL(window.location.href).searchParams.get(CONNECTION_PARAM)

/** Recuerda en la URL la conexión de esta ventana: al recargar se vuelve a abrir. */
export function setWindowConnectionParam(connectionId: string | null): void {
  const url = new URL(window.location.href)
  if (connectionId) url.searchParams.set(CONNECTION_PARAM, connectionId)
  else url.searchParams.delete(CONNECTION_PARAM)
  window.history.replaceState(null, '', url)
}

/** Título de la ventana (barra de tareas, Mission Control, Alt+Tab). */
export async function setWindowTitle(title: string): Promise<void> {
  document.title = title
  if (!isTauri()) return
  const { getCurrentWindow } = await import('@tauri-apps/api/window')
  await getCurrentWindow().setTitle(title)
}

/** Botones de ventana propios (Windows). */
export async function windowAction(action: 'minimize' | 'toggleMaximize' | 'close'): Promise<void> {
  if (!isTauri()) return
  const { getCurrentWindow } = await import('@tauri-apps/api/window')
  await getCurrentWindow()[action]()
}

/** Avisa cuando la ventana se maximiza o restaura (para cambiar el icono). Devuelve la función para dejar de escuchar. */
export async function onMaximizedChange(cb: (maximized: boolean) => void): Promise<() => void> {
  if (!isTauri()) return () => {}
  const { getCurrentWindow } = await import('@tauri-apps/api/window')
  const w = getCurrentWindow()
  cb(await w.isMaximized())
  return w.onResized(async () => cb(await w.isMaximized()))
}

/**
 * Para el cierre de la ventana si `shouldBlock()` (cambios sin guardar) y llama a `onBlocked` para preguntar.
 * Devuelve la función para dejar de escuchar. En el navegador, el aviso propio de `beforeunload`.
 */
export async function guardWindowClose(shouldBlock: () => boolean, onBlocked: () => void): Promise<() => void> {
  if (!isTauri()) {
    const handler = (e: BeforeUnloadEvent) => {
      if (shouldBlock()) e.preventDefault()
    }
    window.addEventListener('beforeunload', handler)
    return () => window.removeEventListener('beforeunload', handler)
  }
  const { getCurrentWindow } = await import('@tauri-apps/api/window')
  return getCurrentWindow().onCloseRequested((e) => {
    if (!shouldBlock()) return
    e.preventDefault()
    onBlocked()
  })
}

/**
 * Zoom de toda la ventana (1 = 100 %). En escritorio es el del propio visor, como el zoom de VS Code: escala la
 * interfaz entera y Monaco lo detecta como un cambio de resolución. En el navegador (desarrollo), `zoom` de CSS
 * (base.css compensa las alturas de pantalla completa).
 */
export async function setWindowZoom(factor: number): Promise<void> {
  const root = document.documentElement
  // El CSS lo usa para que los tamaños mínimos sigan siendo de píxeles reales (base.css).
  root.style.setProperty('--app-zoom', String(factor))
  if (!isTauri()) {
    root.style.zoom = factor === 1 ? '' : String(factor)
    if (factor === 1) delete root.dataset.zoom
    else root.dataset.zoom = ''
    return
  }
  const { getCurrentWebview } = await import('@tauri-apps/api/webview')
  await getCurrentWebview().setZoom(factor)
}

/** Cierra la ventana sin volver a preguntar (tras confirmar que se descartan los cambios). */
export async function destroyWindow(): Promise<void> {
  if (!isTauri()) return
  const { getCurrentWindow } = await import('@tauri-apps/api/window')
  await getCurrentWindow().destroy()
}
