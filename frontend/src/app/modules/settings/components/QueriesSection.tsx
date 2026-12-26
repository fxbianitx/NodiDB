import { Input, Select, Switch } from '@/app/components/ui'
import { ROW_LIMIT_CHOICES } from '../constants/settings.constants'
import { useSettingsStore } from '../state/settingsStore'
import SettingRow from './SettingRow'
import { txt } from '../i18n'

const toNumber = (v: string, fallback: number) => {
  const n = Number(v.replace(/\D/g, ''))
  return n > 0 ? n : fallback
}

export default function QueriesSection() {
  const { queries: q, setQueries } = useSettingsStore()
  return (
    <div>
      <SettingRow label={txt.queriesSection.defaultRowLimit} description={txt.queriesSection.appliesToNewQueryTabs}>
        <Select size="sm" className="w-36" aria-label={txt.queriesSection.defaultRowLimit} value={q.defaultRowLimit === null ? 'none' : String(q.defaultRowLimit)} onValueChange={(v) => setQueries({ defaultRowLimit: v === 'none' ? null : Number(v) })} options={ROW_LIMIT_CHOICES} />
      </SettingRow>
      <SettingRow label={txt.queriesSection.queryTimeoutS}>
        <Input size="sm" mono className="w-24 text-right" inputMode="numeric" aria-label={txt.queriesSection.queryTimeout} value={String(q.queryTimeoutSec)} onChange={(e) => setQueries({ queryTimeoutSec: toNumber(e.target.value, q.queryTimeoutSec) })} />
      </SettingRow>
      <SettingRow label={txt.queriesSection.confirmWritesInProduction} description={txt.queriesSection.insertUpdateDeleteAndStructure}>
        <Switch aria-label={txt.queriesSection.confirmWritesInProduction} checked={q.confirmProduction} onCheckedChange={(confirmProduction) => setQueries({ confirmProduction })} />
      </SettingRow>
      <SettingRow label={txt.queriesSection.confirmBulkDeletesAndChanges} description={txt.queriesSection.inAnyEnvironmentDeleteOr}>
        <Switch aria-label={txt.queriesSection.confirmBulkDeletesAndChanges} checked={q.confirmDestructive} onCheckedChange={(confirmDestructive) => setQueries({ confirmDestructive })} />
      </SettingRow>
      <SettingRow label={txt.queriesSection.warnAboutHeavyQueries} description={txt.queriesSection.inProductionAndStagingThe}>
        <Switch aria-label={txt.queriesSection.warnAboutHeavyQueries} checked={q.warnHeavyQueries} onCheckedChange={(warnHeavyQueries) => setQueries({ warnHeavyQueries })} />
      </SettingRow>
      <SettingRow label={txt.queriesSection.scannedRowsBeforeWarning} description={txt.queriesSection.rowsReadWithoutAnIndex}>
        <Input size="sm" mono className="w-28 text-right" inputMode="numeric" aria-label={txt.queriesSection.scannedRowsBeforeWarning} disabled={!q.warnHeavyQueries} value={String(q.heavyQueryRows)} onChange={(e) => setQueries({ heavyQueryRows: toNumber(e.target.value, q.heavyQueryRows) })} />
      </SettingRow>
      <SettingRow label={txt.queriesSection.saveHistory} description={txt.queriesSection.recordsEveryQueryYouRun}>
        <Switch aria-label={txt.queriesSection.saveHistory} checked={q.saveHistory} onCheckedChange={(saveHistory) => setQueries({ saveHistory })} />
      </SettingRow>
      <SettingRow label={txt.queriesSection.maximumHistoryEntries}>
        <Input size="sm" mono className="w-24 text-right" inputMode="numeric" aria-label={txt.queriesSection.maximumEntries} disabled={!q.saveHistory} value={String(q.maxHistory)} onChange={(e) => setQueries({ maxHistory: toNumber(e.target.value, q.maxHistory) })} />
      </SettingRow>
    </div>
  )
}
