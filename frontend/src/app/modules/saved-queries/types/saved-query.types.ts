export interface SavedQuery {
  id: string
  name: string
  description?: string
  sql: string
  folder: string
  connectionId?: string
  createdAt: string
  updatedAt: string
}

export type SavedQueryDraft = Pick<SavedQuery, 'name' | 'sql' | 'folder'> & Partial<Pick<SavedQuery, 'description' | 'connectionId'>>

/** Campos a cambiar. `expectedSql`: el SQL que tenía al abrirla; si ya es otro, el backend no lo pisa (`SAVED_QUERY_CHANGED`). */
export type SavedQueryPatch = Partial<SavedQueryDraft> & { expectedSql?: string }

/** Petición para abrir el diálogo "Guardar consulta". */
export interface SaveDialogRequest {
  sql: string
  defaultName?: string
  /** Conexión actual (para la casilla "Asociar a la conexión actual"). */
  connectionId?: string
  connectionName?: string
  onSaved?: (saved: SavedQuery) => void
}
