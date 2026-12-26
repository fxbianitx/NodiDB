import type { LucideIcon } from 'lucide-react'

export type PaletteGroup = 'actions' | 'connections' | 'tables' | 'savedQueries' | 'recent'
export type PaletteMode = 'all' | 'actions' | 'tables' | 'queries'

export interface PaletteItem {
  id: string
  group: PaletteGroup
  title: string
  /** Contexto secundario ("public · ~12k filas"). */
  secondary?: string
  icon: LucideIcon
  shortcut?: string
  /** Posiciones de las letras coincidentes en el título. */
  indices: number[]
  score: number
  run: () => void
}

export interface TableRef {
  connectionId: string
  database: string
  schema: string
  table: string
}
