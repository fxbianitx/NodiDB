import { isDesktopApp } from '@/app/api'
import type { FieldDef } from '../engines/engine.types'
import { txt } from '../i18n'

type FileKind = NonNullable<FieldDef['fileKind']>

/** Rutas de ejemplo en el navegador (no hay diálogo nativo). */
const SIMULATED: Record<FileKind, string> = {
  database: '~/datos/nueva_base.db',
  key: '~/.ssh/id_ed25519',
  certificate: '~/certs/ca.pem',
  credentials: '~/claves/credenciales.json',
}

const FILTERS: Record<FileKind, { name: string; extensions: string[] }[]> = {
  database: [{ get name() { return txt.pickFile.databases }, extensions: ['db', 'sqlite', 'sqlite3', 'db3', 'duckdb'] }],
  key: [],
  certificate: [{ get name() { return txt.pickFile.certificates }, extensions: ['pem', 'crt', 'cer', 'key'] }],
  credentials: [{ name: 'JSON', extensions: ['json'] }],
}

const TITLES: Record<FileKind, string> = {
  get database() { return txt.pickFile.chooseADatabaseFile },
  get key() { return txt.pickFile.chooseAPrivateKey },
  get certificate() { return txt.pickFile.chooseACertificate },
  get credentials() { return txt.pickFile.chooseACredentialsFile },
}

/** Abre el selector de archivos del sistema (en escritorio). Devuelve la ruta o null si se cancela. */
export async function pickFile(kind: FileKind = 'database'): Promise<string | null> {
  if (!isDesktopApp()) return SIMULATED[kind]
  const { open } = await import('@tauri-apps/plugin-dialog')
  const filters = FILTERS[kind].length ? [...FILTERS[kind], { name: txt.pickFile.allFiles, extensions: ['*'] }] : undefined
  const path = await open({ title: TITLES[kind], multiple: false, directory: false, filters })
  return typeof path === 'string' ? path : null
}
