import { Database } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Switch } from '@/app/components/ui'
import { invoke, isDesktopApp, type AppInfo } from '@/app/api'
import { UpdateButton, updateStatusText, useUpdatesStore } from '@/app/modules/updates'
import { APP_NAME, APP_VERSION } from '../constants/settings.constants'
import { useSettingsStore } from '../state/settingsStore'
import SettingRow from './SettingRow'
import { txt } from '../i18n'

export default function AboutSection() {
  const [backend, setBackend] = useState<AppInfo | null>(null)
  const status = useUpdatesStore((s) => s.status)
  const { updates, setUpdates } = useSettingsStore()
  useEffect(() => {
    invoke<AppInfo>('app_info').then(setBackend, () => setBackend(null))
  }, [])
  const desktop = isDesktopApp()
  return (
    <div>
      <div className="flex items-center gap-4 py-4">
        <Database size={32} strokeWidth={1.4} className="text-accent-text" />
        <div>
          <p className="text-base font-semibold">{APP_NAME}</p>
          <p className="font-mono text-[length:var(--fs-ui-sm)] text-muted">{txt.aboutSection.version} {APP_VERSION}</p>
          <p className="font-mono text-[length:var(--fs-ui-sm)] text-muted">
            {desktop && backend ? `Backend Rust ${backend.version} · ${backend.os} ${backend.arch}` : txt.aboutSection.browserModeSimulatedData}
          </p>
          <p className="mt-1 text-[length:var(--fs-ui-sm)] text-muted">{txt.aboutSection.databaseClientExploreQueryAnd}</p>
        </div>
      </div>
      {desktop && (
        <>
          <SettingRow label={txt.aboutSection.updates} description={updateStatusText(status)}>
            <UpdateButton />
          </SettingRow>
          <SettingRow label={txt.aboutSection.checkForUpdatesAutomatically} description={txt.aboutSection.whenTheAppOpensAnd}>
            <Switch aria-label={txt.aboutSection.checkForUpdatesAutomatically} checked={updates.autoCheck} onCheckedChange={(autoCheck) => setUpdates({ autoCheck })} />
          </SettingRow>
        </>
      )}
    </div>
  )
}
