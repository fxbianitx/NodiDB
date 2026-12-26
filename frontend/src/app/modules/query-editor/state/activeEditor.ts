/** Acciones del editor SQL visible (para comandos de la paleta y para insertar texto desde otros módulos). */
export interface ActiveEditor {
  tabId: string
  run: () => void
  runCurrent: () => void
  /** El motor de la pestaña sabe explicar el plan. */
  canExplain: () => boolean
  explain: () => void
  format: () => void
  save: () => void
  insertText: (text: string) => void
}

let active: ActiveEditor | null = null

export function registerActiveEditor(editor: ActiveEditor): () => void {
  active = editor
  return () => {
    if (active === editor) active = null
  }
}

export const getActiveEditor = (): ActiveEditor | null => active

/** API pública: inserta SQL en el editor visible; false si no hay ninguno. */
export function insertIntoActiveEditor(text: string): boolean {
  if (!active) return false
  active.insertText(text)
  return true
}
