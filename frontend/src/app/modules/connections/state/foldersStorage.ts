import { safeLocalStorage } from '@/app/utils/deferredStorage'

/**
 * Carpetas creadas a mano. Las que tienen conexiones salen de ellas; estas se guardan aparte para que una carpeta
 * vacía siga ahí al volver a abrir la app y se vea en todas las ventanas.
 */
const KEY = 'appname-connection-folders'

export function readFolders(): string[] {
  try {
    const list: unknown = JSON.parse(safeLocalStorage.getItem(KEY) ?? '[]')
    return Array.isArray(list) ? list.filter((f) => typeof f === 'string') : []
  } catch {
    return []
  }
}

export const saveFolders = (folders: string[]): void => safeLocalStorage.setItem(KEY, JSON.stringify(folders))

/** Avisa cuando otra ventana crea o quita una carpeta. */
export function onFoldersChanged(listener: (folders: string[]) => void): void {
  if (typeof window !== 'undefined') window.addEventListener('storage', (e) => e.key === KEY && listener(readFolders()))
}
