import { registerMock } from '@/app/api/mockRegistry'
import { getEngine } from '../engines/registry'
import { authMethodOf } from '../engines/fieldValues'
import type { Connection, ConnectionDraft, TestConnectionResult } from '../types/connection.types'
import { validateDraft } from '../utils/validation'
import { SEED_CONNECTIONS } from './connections.seed'

const wait = (ms: number) => new Promise<void>((r) => setTimeout(r, ms))
/** El mock guarda las conexiones en localStorage: así las comparten todas las ventanas (como el backend real). */
const STORAGE_KEY = 'nodidb.mock.connections'
function load(): Connection[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (raw) return JSON.parse(raw) as Connection[]
  } catch {
    /* datos dañados: se vuelve a las de ejemplo */
  }
  return SEED_CONNECTIONS.map((c) => ({ ...c }))
}
const persist = () => localStorage.setItem(STORAGE_KEY, JSON.stringify(store))
let store: Connection[] = load()

const VERSIONS: Partial<Record<Connection['engine'], string>> = {
  postgres: 'PostgreSQL 16.2', mysql: 'MySQL 8.0.36', mariadb: 'MariaDB 11.4.2', mssql: 'SQL Server 2022 (16.0.4105)',
  oracle: 'Oracle Database 23ai', sqlite: 'SQLite 3.45.1', duckdb: 'DuckDB 1.1.3', cockroachdb: 'CockroachDB v24.2',
  redshift: 'Redshift 1.0.77467', clickhouse: 'ClickHouse 24.8', snowflake: 'Snowflake 8.40', bigquery: 'BigQuery',
  tidb: 'TiDB v8.1.0', firebird: 'Firebird 5.0', libsql: 'libSQL 0.24',
}

const arg = <T>(args: object | undefined, key: string): T => (args as Record<string, T>)[key]

function toConnection(draft: ConnectionDraft, prev?: Connection): Connection {
  const { secrets, saveSecrets, id, ...rest } = draft
  void id
  const typed = Object.entries(secrets).filter(([, v]) => v).map(([k]) => k)
  const savedSecrets = saveSecrets ? [...new Set([...(prev?.savedSecrets ?? draft.savedSecrets), ...typed])] : []
  return {
    ...rest,
    id: prev?.id ?? `conn-${Date.now()}`,
    savedSecrets,
    createdAt: prev?.createdAt ?? new Date().toISOString(),
    lastUsedAt: prev?.lastUsedAt ?? null,
  }
}

/** Simula la prueba: valida con el registro del motor y comprueba que haya contraseña si el método la usa. */
function testDraft(d: ConnectionDraft): TestConnectionResult {
  const engine = getEngine(d.engine)
  const { errors } = validateDraft({ ...d, name: d.name || 'prueba' })
  const first = Object.values(errors)[0]
  if (first) return { ok: false, message: `Revisa el formulario: hay campos obligatorios sin completar.` }
  if (d.host.toLowerCase().includes('fail')) return { ok: false, message: `No se pudo resolver el host "${d.host}".` }
  const method = authMethodOf(engine, d.authMethod)
  const needsPassword = method.fields.some((f) => f.key === 'secret.password')
  if (needsPassword && !d.secrets.password && !d.savedSecrets.includes('password'))
    return { ok: false, message: 'Autenticación fallida: falta la contraseña.' }
  const latencyMs = engine.transport === 'file' ? 2 + Math.round(Math.random() * 6) : 12 + Math.round(Math.random() * 90)
  return { ok: true, latencyMs, serverVersion: VERSIONS[d.engine] ?? engine.name }
}

registerMock('list_connections', () => (store = load()).map((c) => ({ ...c, ssh: { ...c.ssh }, ssl: { ...c.ssl }, params: { ...c.params } })))

registerMock('save_connection', (args) => {
  const draft = arg<ConnectionDraft>(args, 'draft')
  const prev = draft.id ? store.find((c) => c.id === draft.id) : undefined
  const saved = toConnection(draft, prev)
  store = prev ? store.map((c) => (c.id === saved.id ? saved : c)) : [...store, saved]
  persist()
  return saved
})

registerMock('set_connection_read_only', (args) => {
  const id = arg<string>(args, 'id')
  const readOnly = arg<boolean>(args, 'readOnly')
  const prev = store.find((c) => c.id === id)
  if (!prev) throw Object.assign(new Error('La conexión no existe.'), { code: 'NOT_FOUND' })
  const saved = { ...prev, readOnly }
  store = store.map((c) => (c.id === id ? saved : c))
  persist()
  return saved
})

registerMock('delete_connection', (args) => {
  const id = arg<string>(args, 'id')
  store = store.filter((c) => c.id !== id)
  persist()
  return null
})

registerMock('test_connection', async (args) => {
  await wait(350)
  return testDraft(arg<ConnectionDraft>(args, 'draft'))
})

// Sin backend no hay sesiones que sobrevivan a una recarga.
registerMock('resume_connection', async () => null)

registerMock('connect', async (args) => {
  await wait(400)
  const conn = store.find((c) => c.id === arg<string>(args, 'id'))
  if (!conn) throw new Error('La conexión no existe.')
  if (conn.name.includes('Staging'))
    throw new Error(`No se pudo conectar a ${conn.host}:${conn.port}: tiempo de espera agotado.`)
  const secrets = arg<Record<string, string> | undefined>(args, 'secrets') ?? {}
  const method = authMethodOf(getEngine(conn.engine), conn.authMethod)
  const needsPassword = method.fields.some((f) => f.key === 'secret.password')
  if (needsPassword && !conn.savedSecrets.includes('password') && secrets.password === undefined)
    throw new Error('Autenticación fallida: falta la contraseña.')
  const remembered = arg<boolean | undefined>(args, 'remember') ? Object.keys(secrets).filter((k) => secrets[k]) : []
  const updated = { ...conn, savedSecrets: [...new Set([...conn.savedSecrets, ...remembered])], lastUsedAt: new Date().toISOString() }
  store = store.map((c) => (c.id === conn.id ? updated : c))
  persist()
  return updated
})

registerMock('disconnect', () => null)
