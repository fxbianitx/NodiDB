import type { ErRelation } from '../types/er.types'
import { txt } from '../i18n'

/** "public.orders" → "orders" */
export const shortName = (tableId: string): string => tableId.split('.').pop() ?? tableId

/** Columnas de un lado de la clave: «cliente_id» o «(anio, numero)». */
export const relationColumns = (r: ErRelation, side: 'from' | 'to'): string => {
  const names = r.columns.map((c) => c[side])
  return names.length > 1 ? `(${names.join(', ')})` : names[0]
}

/** Tipo de relación en pocas palabras: "1 a muchos", "1 a 1"… */
export const cardinalityLabel = (r: ErRelation): string => (r.unique ? txt.describe.oneToOne : txt.describe.oneToMany) + (r.nullable ? txt.describe.optionalSuffix : '')

/** Explicación en lenguaje natural de la relación (se ve al pasar el ratón por la línea). */
export function describeRelation(r: ErRelation): string {
  const parent = shortName(r.toTable)
  const child = shortName(r.fromTable)
  if (r.fromTable === r.toTable) return txt.describe.eachRowInCanPoint(child)
  const many = r.unique
    ? txt.describe.eachRowInHasAt(parent, child)
    : txt.describe.eachRowInCanHave(parent, child)
  const parentSide = r.nullable
    ? txt.describe.aRowInMayHave(child, parent, relationColumns(r, 'from'))
    : txt.describe.eachRowInAlwaysHas(child, parent)
  return many + parentSide
}
