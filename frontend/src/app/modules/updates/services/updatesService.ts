import { isDesktopApp } from '@/app/api'
import type { Update } from '@tauri-apps/plugin-updater'

/**
 * Actualizaciones con el plugin de Tauri: consulta `latest.json` de la última versión publicada en GitHub
 * Releases y verifica su firma con la clave pública de `backend/tauri.conf.json`. Solo en la app de escritorio.
 */
export type { Update }

export async function checkForUpdate(): Promise<Update | null> {
  if (!isDesktopApp()) return null
  const { check } = await import('@tauri-apps/plugin-updater')
  return check({ timeout: 30_000 })
}

/** Descarga e instala; `onProgress(descargado, total?)` en bytes. En Windows el instalador cierra la app. */
export async function installUpdate(update: Update, onProgress: (downloaded: number, total?: number) => void): Promise<void> {
  let downloaded = 0
  let total: number | undefined
  await update.downloadAndInstall((e) => {
    if (e.event === 'Started') total = e.data.contentLength
    if (e.event === 'Progress') downloaded += e.data.chunkLength
    onProgress(downloaded, total)
  })
}

export async function restartApp(): Promise<void> {
  const { relaunch } = await import('@tauri-apps/plugin-process')
  await relaunch()
}
