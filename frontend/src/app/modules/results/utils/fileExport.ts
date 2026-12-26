import type { ExportFormat, FileExportFormat } from '../types/results.types'
import { txt } from '../i18n'

interface FormatInfo {
  label: string
  ext: string
  /** Nombre del filtro en el diálogo de guardar. */
  kind: string
  /** Equivalente en memoria (fuera de la app de escritorio). Excel no tiene. */
  inMemory?: ExportFormat
}

export const FILE_FORMATS: Record<FileExportFormat, FormatInfo> = {
  csv: { label: 'CSV', ext: 'csv', kind: 'CSV', inMemory: 'csv' },
  xlsx: { label: 'Excel', ext: 'xlsx', get kind() { return txt.fileExport.excelWorkbook } },
  json: { label: 'JSON', ext: 'json', kind: 'JSON', inMemory: 'json' },
  sql: { label: 'SQL (INSERT)', ext: 'sql', kind: 'SQL', inMemory: 'insert' },
  tsv: { label: 'TSV', ext: 'tsv', get kind() { return txt.fileExport.tabSeparatedValues }, inMemory: 'tsvHeader' },
  markdown: { label: 'Markdown', ext: 'md', kind: 'Markdown', inMemory: 'markdown' },
}

/** Orden en el menú. */
export const FILE_FORMAT_ORDER: FileExportFormat[] = ['csv', 'xlsx', 'json', 'sql', 'tsv', 'markdown']

/** «public.orders» o «orders» → partes para los INSERT. */
export const tableParts = (name: string): string[] => name.split('.').map((p) => p.trim()).filter(Boolean)
