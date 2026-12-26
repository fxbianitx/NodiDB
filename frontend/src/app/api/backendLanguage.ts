import { getLocale, onLocaleChange } from '@/app/i18n'
import { invoke } from './dataClient'
import { registerMock } from './mockRegistry'

registerMock('set_language', () => null, { latency: [0, 0] })

let synced: Promise<void> = Promise.resolve()

function send(): void {
  // Si falla, Rust sigue en el idioma anterior: sus mensajes con clave los traduce igualmente el frontend.
  synced = invoke<null>('set_language', { language: getLocale() }).then(() => undefined, () => undefined)
}

/** Manda a Rust el idioma de la interfaz, ahora y cada vez que cambie (menú de macOS, agentes de IA y avisos). */
export function syncBackendLanguage(): void {
  send()
  onLocaleChange(send)
}

/** Se resuelve cuando Rust ya tiene el idioma actual (para pedirle textos justo después de cambiarlo). */
export const backendLanguageReady = (): Promise<void> => synced
