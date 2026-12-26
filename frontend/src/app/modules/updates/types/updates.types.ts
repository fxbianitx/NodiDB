/** Estado de la búsqueda e instalación de actualizaciones (compartido por el aviso y Ajustes → Acerca de). */
export type UpdateStatus =
  | { kind: 'idle' }
  | { kind: 'checking' }
  | { kind: 'upToDate'; checkedAt: number }
  | { kind: 'available'; version: string; notes?: string; date?: string }
  | { kind: 'downloading'; version: string; downloaded: number; total?: number }
  | { kind: 'restarting'; version: string }
  | { kind: 'error'; message: string }

