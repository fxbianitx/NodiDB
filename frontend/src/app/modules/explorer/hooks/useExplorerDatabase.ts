import { useExplorerStore } from '../state/explorerStore'

/** Base de datos elegida en el explorador (barra lateral) para una conexión. */
export function useExplorerDatabase(connectionId: string | undefined): string | null {
  return useExplorerStore((s) => (connectionId ? (s.trees[connectionId]?.database ?? null) : null))
}

/** Base y esquema elegidos en el explorador, para las acciones de fuera de un componente (paleta, atajos). */
export function explorerSelection(connectionId: string): { database: string | null; schema: string | null } {
  const tree = useExplorerStore.getState().trees[connectionId]
  return { database: tree?.database ?? null, schema: tree?.schema ?? null }
}
