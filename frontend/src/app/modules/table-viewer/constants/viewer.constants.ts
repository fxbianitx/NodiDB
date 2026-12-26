import type { FilterOperator, TableSubTab } from '../types/table-viewer.types'
import { common } from '@/app/i18n'
import { txt } from '../i18n'

export const SUB_TABS: { id: TableSubTab; label: string }[] = [
  { id: 'data', get label() { return txt.viewerConstants.data } },
  { id: 'structure', get label() { return common.structure } },
  { id: 'relations', get label() { return common.relationships } },
  { id: 'ddl', label: 'DDL' },
]

export const OPERATORS: { value: FilterOperator; label: string }[] = [
  { value: '=', label: '=' },
  { value: '<>', label: '≠' },
  { value: '>', label: '>' },
  { value: '<', label: '<' },
  { value: '>=', label: '≥' },
  { value: '<=', label: '≤' },
  { value: 'LIKE', label: 'LIKE' },
  { value: 'ILIKE', label: 'ILIKE' },
  { value: 'IN', label: 'IN' },
  { value: 'NOT IN', label: 'NOT IN' },
  { value: 'IS NULL', label: 'IS NULL' },
  { value: 'IS NOT NULL', label: 'IS NOT NULL' },
  { value: 'BETWEEN', label: 'BETWEEN' },
]

export const NO_VALUE_OPERATORS: FilterOperator[] = ['IS NULL', 'IS NOT NULL']
export const PAGE_SIZES = [50, 100, 500, 1000]
export const DEFAULT_PAGE_SIZE = 100
