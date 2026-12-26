import { NO_VALUE_OPERATORS } from '../constants/viewer.constants'
import type { FilterErrors, TableFilter } from '../types/table-viewer.types'
import { txt } from '../i18n'

const NUMERIC = /int|numeric|decimal|float|double|real|serial|money/i
const COMPARE = ['=', '<>', '>', '<', '>=', '<=', 'BETWEEN']
const isNumber = (v: string) => /^-?\d+(\.\d+)?$/.test(v.trim())

/** Errores por id de filtro (vacío = válido). */
export function validateFilters(filters: TableFilter[], typeOf: (column: string) => string | undefined): FilterErrors {
  const errors: FilterErrors = {}
  for (const f of filters) {
    if (!f.column) errors[f.id] = txt.filterValidation.chooseAColumn
    else if (NO_VALUE_OPERATORS.includes(f.operator)) continue
    else if (!f.value.trim()) errors[f.id] = txt.filterValidation.missingValue
    else if (f.operator === 'BETWEEN' && !(f.value2 ?? '').trim()) errors[f.id] = txt.filterValidation.missingSecondValue
    else {
      const type = typeOf(f.column) ?? ''
      const values = f.operator === 'BETWEEN' ? [f.value, f.value2 ?? ''] : [f.value]
      if (NUMERIC.test(type) && COMPARE.includes(f.operator) && !values.every(isNumber)) errors[f.id] = txt.filterValidation.mustBeANumber
    }
  }
  return errors
}
