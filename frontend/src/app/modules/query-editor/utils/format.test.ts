import { expect, it } from 'vitest'
import { formatError, formatSql } from './format'

it('un SQL incompleto da un mensaje corto con la posición', async () => {
  const error = await formatSql('select a\nfrom t where (b = 1 and').catch((e: unknown) => e)
  expect(formatError(error)).toMatch(/^No se pudo formatear el SQL: revisa la línea 2, columna \d+$/)
  expect(formatError(new Error('otra cosa'))).toBe('No se pudo formatear el SQL: está incompleto o tiene un error')
})
