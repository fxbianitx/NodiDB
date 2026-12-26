import { FOLDER_LABELS } from '../constants/explorer.constants'
import type { ExplorerNode } from '../types/explorer.types'

/** Texto de un nodo del árbol: el nombre del objeto o, en las carpetas, «Tablas (12)» en el idioma actual. */
export const nodeLabel = (n: ExplorerNode): string =>
  n.meta.folderKind ? `${FOLDER_LABELS[n.meta.folderKind]} (${n.meta.childCount ?? 0})` : n.label
