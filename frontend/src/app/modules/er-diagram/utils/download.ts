/** Descarga un archivo generado (en la app de escritorio, mañana, con el diálogo "Guardar como" de Tauri). */
export function download(fileName: string, content: string | Blob, mime?: string): void {
  const url = URL.createObjectURL(content instanceof Blob ? content : new Blob([content], { type: mime }))
  const a = document.createElement('a')
  a.href = url
  a.download = fileName
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

/** Nombre de archivo seguro a partir de un título. */
export const fileSafe = (name: string) => name.trim().replace(/[\\/:*?"<>|]+/g, '-').replace(/\s+/g, '_') || 'diagrama'
