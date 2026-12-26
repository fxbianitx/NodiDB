import { formatClock } from '@/app/utils/format'
import type { UpdateStatus } from '../types/updates.types'
import { txt } from '../i18n'

const mb = (bytes: number) => `${(bytes / 1024 / 1024).toFixed(1)} MB`

/** Texto corto del estado, para Ajustes → Acerca de. */
export function updateStatusText(s: UpdateStatus): string {
  switch (s.kind) {
    case 'idle':
      return txt.statusText.notCheckedYet
    case 'checking':
      return txt.statusText.checkingForUpdates
    case 'upToDate':
      return txt.statusText.youHaveTheLatestVersion(formatClock(new Date(s.checkedAt)))
    case 'available':
      return txt.statusText.nodiDBIsAvailable(s.version)
    case 'downloading':
      return s.total
        ? txt.statusText.downloadingOf(s.version, Math.min(100, Math.round((s.downloaded / s.total) * 100)), mb(s.total))
        : txt.statusText.downloading(s.version, mb(s.downloaded))
    case 'restarting':
      return txt.statusText.installedRestarting(s.version)
    case 'error':
      return s.message
  }
}
