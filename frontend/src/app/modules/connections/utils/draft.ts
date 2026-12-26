import {
  DEFAULT_CONNECT_TIMEOUT,
  DEFAULT_FOLDER,
  DEFAULT_QUERY_TIMEOUT,
  DEFAULT_SSH_PORT,
} from '../constants/connection.constants'
import { getEngine } from '../engines/registry'
import { authMethodOf, defaultAuthMethod, defaultParams } from '../engines/fieldValues'
import { common } from '@/app/i18n'
import { environmentOf } from '@/app/utils/connection'
import type { Connection, ConnectionDraft, DbEngine } from '../types/connection.types'

export function emptyDraft(engineId: DbEngine = 'postgres', folder: string = DEFAULT_FOLDER): ConnectionDraft {
  const engine = getEngine(engineId)
  const method = defaultAuthMethod(engine)
  return {
    name: '',
    engine: engine.id,
    color: 'blue',
    environment: 'development',
    folder,
    host: '',
    port: engine.defaultPort ?? 0,
    database: '',
    user: '',
    filePath: '',
    authMethod: method.id,
    params: defaultParams(engine, method),
    savedSecrets: [],
    ssl: { mode: engine.ssl?.defaultMode ?? '', caPath: '', certPath: '', keyPath: '', rejectUnauthorized: true },
    ssh: { enabled: false, host: '', port: DEFAULT_SSH_PORT, user: '', authMethod: 'key', keyPath: '' },
    readOnly: true,
    connectTimeoutSec: DEFAULT_CONNECT_TIMEOUT,
    queryTimeoutSec: DEFAULT_QUERY_TIMEOUT,
    secrets: {},
    saveSecrets: true,
  }
}

/** Cambia de motor conservando lo que tiene sentido (nombre, color, carpeta, host, usuario, SSH…). */
export function changeEngine(d: ConnectionDraft, engineId: DbEngine): ConnectionDraft {
  const prev = getEngine(d.engine)
  const base = emptyDraft(engineId, d.folder)
  const engine = getEngine(engineId)
  const sameTransport = prev.transport === engine.transport
  const keepPort = d.port !== 0 && d.port !== prev.defaultPort
  return {
    ...base,
    id: d.id,
    name: d.name,
    color: d.color,
    environment: d.environment,
    readOnly: d.readOnly,
    connectTimeoutSec: d.connectTimeoutSec,
    queryTimeoutSec: d.queryTimeoutSec,
    host: sameTransport ? d.host : '',
    user: sameTransport ? d.user : '',
    database: sameTransport ? d.database : '',
    filePath: sameTransport ? d.filePath : '',
    port: keepPort && engine.defaultPort ? d.port : base.port,
    ssh: engine.ssh ? d.ssh : base.ssh,
    secrets: sameTransport ? d.secrets : {},
  }
}

/** Cambia el método de autenticación y rellena los valores por defecto de sus campos. */
export function changeAuthMethod(d: ConnectionDraft, methodId: string): ConnectionDraft {
  const engine = getEngine(d.engine)
  const method = authMethodOf(engine, methodId)
  return { ...d, authMethod: method.id, params: { ...defaultParams(engine, method), ...d.params } }
}

export function draftFromConnection(c: Connection): ConnectionDraft {
  const { createdAt: _c, lastUsedAt: _l, ...rest } = c
  void _c
  void _l
  return { ...rest, environment: environmentOf(c), ssh: { ...c.ssh }, ssl: { ...c.ssl }, params: { ...c.params }, secrets: {}, saveSecrets: true }
}

/** Copia de una conexión como borrador nuevo (sin id ni secretos guardados). */
export function duplicateDraft(c: Connection): ConnectionDraft {
  const { id: _id, ...draft } = draftFromConnection(c)
  void _id
  return { ...draft, name: common.copyOf(c.name), savedSecrets: [] }
}

/** ¿Mismo contenido? Sin contar el orden de las claves: lo que vuelve del backend trae el suyo. */
export function sameValue(a: unknown, b: unknown): boolean {
  if (typeof a !== 'object' || typeof b !== 'object' || a === null || b === null) return a === b
  const [x, y] = [a as Record<string, unknown>, b as Record<string, unknown>]
  return [...new Set([...Object.keys(x), ...Object.keys(y)])].every((k) => sameValue(x[k], y[k]))
}

/**
 * La conexión cambió por otro lado (se movió de carpeta, se guardó en otra ventana…) con su formulario abierto: lo que
 * no se ha tocado se pone al día y lo que se está escribiendo se respeta.
 */
export function rebaseDraft(draft: ConnectionDraft, start: ConnectionDraft, next: ConnectionDraft): ConnectionDraft {
  const untouched = Object.entries(next).filter(([k]) => {
    const key = k as keyof ConnectionDraft
    return key !== 'secrets' && sameValue(draft[key], start[key])
  })
  return { ...draft, ...Object.fromEntries(untouched) }
}
