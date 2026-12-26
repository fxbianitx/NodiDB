const pad = (n: number) => String(n).padStart(2, '0')

/** "tabla_2026-12-04_1530.csv" */
export function timestampedName(base: string, ext: string, now = new Date()): string {
  const date = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`
  return `${base}_${date}_${pad(now.getHours())}${pad(now.getMinutes())}.${ext}`
}

/** Genera y descarga un archivo con un Blob en el navegador. */
export function downloadText(filename: string, text: string, mime: string): void {
  const url = URL.createObjectURL(new Blob([text], { type: `${mime};charset=utf-8` }))
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
