import { Select, Switch } from '@/app/components/ui'
import { isMac } from '@/app/utils/platform'
import { useSettingsStore } from '../state/settingsStore'
import type { Density } from '../types/settings.types'
import LanguageField from './LanguageField'
import SettingRow from './SettingRow'
import SliderField from './SliderField'
import ThemeSection from './ThemeSection'
import ZoomField from './ZoomField'
import { txt } from '../i18n'

const MOD = isMac() ? '⌘' : 'Ctrl'

export default function AppearanceSection() {
  const { density, uiFontSize, setDensity, setUiFontSize, grid, setGrid } = useSettingsStore()
  return (
    <div>
      <LanguageField />
      <ThemeSection />
      <SettingRow label={txt.appearanceSection.windowZoom} description={txt.appearanceSection.makesTheWholeInterfaceLarger(MOD)}>
        <ZoomField />
      </SettingRow>
      <SettingRow label={txt.appearanceSection.density} description={txt.appearanceSection.rowHeightInListsAnd}>
        <Select size="sm" className="w-36" aria-label={txt.appearanceSection.density} value={density} onValueChange={(v) => setDensity(v as Density)} options={[{ value: 'compact', label: txt.appearanceSection.compact }, { value: 'normal', label: 'Normal' }]} />
      </SettingRow>
      <SettingRow label={txt.appearanceSection.interfaceFontSize}>
        <SliderField label={txt.appearanceSection.interfaceFontSize} value={uiFontSize} min={12} max={14} onChange={setUiFontSize} />
      </SettingRow>
      <SettingRow label={txt.appearanceSection.colorsByDataType} description={txt.appearanceSection.inResultsAndTableData}>
        <Switch aria-label={txt.appearanceSection.colorsByDataType} checked={grid.typeColors} onCheckedChange={(typeColors) => setGrid({ typeColors })} />
      </SettingRow>
      <SettingRow label={txt.appearanceSection.alternatingRows} description={txt.appearanceSection.everyOtherRowGetsA}>
        <Switch aria-label={txt.appearanceSection.alternatingRows} checked={grid.zebra} onCheckedChange={(zebra) => setGrid({ zebra })} />
      </SettingRow>
    </div>
  )
}
