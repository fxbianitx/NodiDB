/** Generador de filas simuladas compartido por los mocks (solo lo importan archivos data/*.mock). */
/** Columna mínima que necesita el generador (compatible con ColumnInfo del explorer). */
export interface MockColumn {
  name: string
  dataType: string
  nullable: boolean
  isPrimaryKey: boolean
}

const NAMES = ['Lucía', 'Mateo', 'Sofía', 'Hugo', 'Valeria', 'Daniel', 'Paula', 'Álvaro', 'Carmen', 'Javier']
const SURNAMES = ['García', 'Martínez', 'López', 'Sánchez', 'Pérez', 'Gómez', 'Ruiz', 'Hernández', 'Díaz', 'Moreno']
const CITIES = ['Madrid', 'Barcelona', 'Valencia', 'Sevilla', 'Bilbao', 'Zaragoza']
const STATUSES = ['pending', 'paid', 'shipped', 'delivered', 'cancelled']

const BASE_TIME = Date.parse('2025-03-01T12:00:00Z')

function textValue(name: string, i: number): string {
  if (name === 'uuid') return `${(i * 2654435761).toString(16).padStart(8, '0')}-0000-4000-8000-${String(i).padStart(12, '0')}`
  if (name === 'notes') return i % 5 === 0 ? `Nota ${i + 1}: ${'texto largo de ejemplo '.repeat(12)}` : `Nota ${i + 1}`
  if (name.includes('email')) return `usuario${i + 1}@example.com`
  if (name === 'first_name') return NAMES[i % NAMES.length]
  if (name === 'last_name') return SURNAMES[(i * 3) % SURNAMES.length]
  if (name.includes('status')) return STATUSES[i % STATUSES.length]
  if (name === 'city') return CITIES[i % CITIES.length]
  if (name.includes('sku')) return `SKU-${1000 + i}`
  if (name === 'name' || name === 'display_name') return `${NAMES[i % NAMES.length]} ${SURNAMES[(i * 3) % SURNAMES.length]}`
  return `${name}_${i + 1}`
}

export function cellValue(c: MockColumn, i: number): unknown {
  if (c.nullable && (i + 1) % 7 === 0) return null
  const t = c.dataType.toLowerCase()
  if (c.isPrimaryKey) return i + 1
  if (t === 'integer' || t === 'bigint') return c.name.endsWith('_id') ? ((i * 7919) % 1000) + 1 : (i * 37) % 100
  if (t.startsWith('numeric')) return Number((((i * 7919) % 100000) / 100).toFixed(2))
  if (t === 'boolean') return i % 3 !== 0
  if (t === 'date') return new Date(BASE_TIME - i * 86_400_000).toISOString().slice(0, 10)
  if (t.startsWith('timestamp')) return new Date(BASE_TIME - i * 3_600_000).toISOString()
  if (t === 'jsonb') return { index: i + 1, tags: ['a', 'b'], nested: { ok: i % 2 === 0, score: (i * 13) % 100 } }
  if (t === 'bytea') return `\\x${(i * 2654435761).toString(16).padStart(8, '0').repeat(6)}`
  if (t === 'inet') return `192.168.${i % 255}.${(i * 7) % 255}`
  if (t.startsWith('character(3)')) return 'EUR'
  if (t.startsWith('character(2)')) return 'ES'
  return textValue(c.name, i)
}

export const generateRows = (columns: MockColumn[], count: number, start = 0): unknown[][] =>
  Array.from({ length: count }, (_, k) => columns.map((c) => cellValue(c, start + k)))
