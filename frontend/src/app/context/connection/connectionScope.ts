import { createJSONStorage, type StateStorage } from 'zustand/middleware'
import { deferredStorage } from '@/app/utils/deferredStorage'

/**
 * Almacenamiento por conexión: cada ventana trabaja con una conexión y sus pestañas, árbol del
 * explorador, etc. se guardan con la clave `<nombre>:<idConexión>`. Así dos ventanas con
 * conexiones distintas no se pisan, y al volver a una conexión se recupera su espacio de trabajo.
 */
let scope: string | null = null

/** Convierte el estado guardado antes de que existiera el almacenamiento por conexión. */
type LegacyMigration = (legacy: string, connectionId: string) => string | null
const legacyByName = new Map<string, LegacyMigration>()

const scopedKey = (name: string, id: string) => `${name}:${id}`

const raw: StateStorage = {
  getItem: (name) => {
    if (!scope) return null
    const current = deferredStorage.getItem(scopedKey(name, scope))
    if (current !== null) return current
    // Primera vez con esta conexión: se recupera lo que hubiera en la clave antigua (sin conexión).
    const legacy = localStorage.getItem(name)
    const migrate = legacyByName.get(name)
    return legacy && migrate ? migrate(legacy, scope) : null
  },
  // Escritura diferida (cada tecla cambia el SQL de la pestaña). La clave se fija al escribir, así que un
  // guardado pendiente nunca acaba en otra conexión.
  setItem: (name, value) => {
    if (scope) deferredStorage.setItem(scopedKey(name, scope), value)
  },
  removeItem: (name) => {
    if (scope) deferredStorage.removeItem(scopedKey(name, scope))
  },
}

/** Úsalo como `storage` en `persist` para que el store sea por conexión. */
export const connectionScopedStorage = createJSONStorage(() => raw)

interface ScopedStore<T> {
  getInitialState: () => T
  setState: (state: T, replace: true) => unknown
  persist: { rehydrate: () => Promise<void> | void; getOptions: () => { name?: string } }
}

const stores: { name: string; reset: () => void; load: () => void }[] = []

/**
 * Cada store por conexión se inscribe aquí (lo hace el propio módulo dueño del store).
 * `legacy` recupera, para una conexión, el estado que se guardaba antes en una sola clave.
 */
export function registerConnectionScopedStore<T>(store: ScopedStore<T>, legacy?: LegacyMigration): void {
  const name = store.persist.getOptions().name ?? ''
  if (legacy) legacyByName.set(name, legacy)
  stores.push({
    name,
    reset: () => store.setState(store.getInitialState(), true),
    load: () => void store.persist.rehydrate(),
  })
}

/** Cambia de conexión: vacía los stores sin escribir y carga los de la nueva conexión. */
export function setConnectionScope(id: string | null): void {
  if (id === scope) return
  scope = null
  for (const s of stores) s.reset()
  scope = id
  if (id) for (const s of stores) s.load()
}

/** Borra todo lo guardado de una conexión (al eliminarla). */
export function clearConnectionData(id: string): void {
  for (const s of stores) deferredStorage.removeItem(scopedKey(s.name, id))
}
