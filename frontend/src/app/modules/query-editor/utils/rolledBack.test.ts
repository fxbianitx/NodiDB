import { expect, it } from 'vitest'
import type { DbMessage } from '@/app/api'
import { rolledBackNotice } from './rolledBack'

const notice: DbMessage = { engine: 'mysql', severity: 'warning', code: 'NODIDB_ROLLED_BACK', message: 'se ha deshecho' }
const other: DbMessage = { engine: 'mysql', severity: 'warning', code: '1265', message: 'otro' }

it('encuentra el aviso en cualquier resultado o junto al error', () => {
  expect(rolledBackNotice([{ messages: [] }, { messages: [other, notice] }])).toBe('se ha deshecho')
  expect(rolledBackNotice([], [other, notice])).toBe('se ha deshecho')
  expect(rolledBackNotice([{ messages: [other] }, {}], [other])).toBeUndefined()
})
