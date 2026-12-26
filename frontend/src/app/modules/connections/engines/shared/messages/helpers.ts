import type { DbMessage } from '@/app/api'
import { txt } from '../../../i18n'

/** Nombre entre comillas (« » en español), o un texto alternativo si no se conoce. */
export const name = (v: string | undefined, fallback: string) => (v ? txt.unnamed.quoted(v) : fallback)

/** Primer identificador entre comillas del texto del motor: `relation "foo" does not exist` → foo. */
export const quoted = (text: string, index = 0): string | undefined => [...text.matchAll(/"([^"]+)"/g)][index]?.[1]

/** Tabla del mensaje: el campo del motor o, si falta, la que cita el texto. */
export const tableOf = (m: DbMessage) => m.table ?? quoted(m.message)
