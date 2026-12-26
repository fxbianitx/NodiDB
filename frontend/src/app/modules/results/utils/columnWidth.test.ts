import { describe, expect, it } from 'vitest'
import { MAX_INITIAL_WIDTH, MIN_INITIAL_WIDTH } from '../constants/grid.constants'
import { autofitWidth, headerWidth, initialSizes } from './columnWidth'

const id = { name: 'id', dataType: 'bigint', isPrimaryKey: true }
const email = { name: 'customer_email_address', dataType: 'varchar(255)' }

describe('ancho de columnas', () => {
  it('sin datos, ninguna columna queda por debajo del mínimo ni recorta su cabecera', () => {
    const sizes = initialSizes([id, email], [])
    expect(sizes['0']).toBe(MIN_INITIAL_WIDTH)
    expect(sizes['1']).toBeGreaterThanOrEqual(headerWidth(email))
  })

  it('la cabecera cuenta el botón ⋯, los iconos de clave y la flecha de orden', () => {
    // «id» con su llave: 2 × 7,2 + 15 (llave) + 15 (flecha) + 44 (relleno, ⋯ y asa).
    expect(headerWidth(id)).toBe(89)
    // Sin llave manda el tipo, que es más largo: 6 × 6,1 + 44.
    expect(headerWidth({ name: 'id', dataType: 'bigint' })).toBe(81)
  })

  it('el contenido ensancha la columna, con un tope al abrir', () => {
    const rows = [[1, 'a'.repeat(30)]]
    expect(initialSizes([id, email], rows)['1']).toBe(Math.ceil(30 * 7.2 + 24))
    expect(initialSizes([id, email], [[1, 'a'.repeat(500)]])['1']).toBe(MAX_INITIAL_WIDTH)
  })

  it('el ajuste con doble clic puede estrechar por debajo del mínimo inicial, pero no recortar la cabecera', () => {
    expect(autofitWidth(id, 0, [[7]])).toBe(headerWidth(id))
  })
})
