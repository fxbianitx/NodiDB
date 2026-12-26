import { Select } from '@/app/components/ui'
import { useSettingsStore } from '../state/settingsStore'
import type { DiagramSettings, ErEdgeInfo, ErNotation } from '../types/settings.types'
import { ER_THEMES } from '../constants/settings.constants'
import ColorField from './ColorField'
import ErThemeCards from './ErThemeCards'
import SettingGroup from './SettingGroup'
import SettingRow from './SettingRow'
import { common } from '@/app/i18n'
import { txt } from '../i18n'

const NOTATIONS: { value: ErNotation; label: string }[] = [
  { value: 'full', get label() { return txt.diagramSection.full } },
  { value: 'simple', get label() { return txt.diagramSection.simple } },
]
const EDGE_INFO: { value: ErEdgeInfo; label: string }[] = [
  { value: 'full', get label() { return txt.diagramSection.typeAndExplanation } },
  { value: 'type', get label() { return txt.diagramSection.typeOnly } },
  { value: 'off', get label() { return txt.diagramSection.nothing } },
]
const DIRECTIONS = [
  { value: 'RIGHT', get label() { return txt.diagramSection.leftRight } },
  { value: 'DOWN', get label() { return txt.diagramSection.topBottom } },
]
const MODES = [
  { value: 'all', get label() { return txt.diagramSection.allColumns } },
  { value: 'keys', get label() { return txt.diagramSection.keysOnly } },
  { value: 'tables', get label() { return txt.diagramSection.tablesOnly } },
]

/** Preferencias del diagrama ER: estilo, relaciones, colores y vista inicial. */
export default function DiagramSection() {
  const d = useSettingsStore((s) => s.diagram)
  const set = useSettingsStore((s) => s.setDiagram)
  const info = ER_THEMES.find((t) => t.id === d.theme) ?? ER_THEMES[0]
  const locked = info.fixedNotation
  const select = <K extends keyof DiagramSettings>(key: K, label: string, options: { value: string; label: string }[], width = 'w-48') => (
    <Select size="sm" className={width} aria-label={label} value={String(d[key])} options={options} onValueChange={(v) => set({ [key]: v } as Partial<DiagramSettings>)} />
  )
  const fixed = locked ? txt.diagramSection.fixedInTheStyle(info.label) : undefined
  return (
    <div>
      <SettingGroup title={txt.diagramSection.style} description={txt.diagramSection.howTablesAndRelationshipsAre}>
        <div className="border-b border-border pb-4 pt-2">
          <ErThemeCards value={d.theme} onChange={(theme) => set({ theme })} />
          {info.note && <p className="mt-3 max-w-xl text-[11px] text-muted">{info.note} {txt.diagramSection.parentAndChildHighlightingWorks}</p>}
        </div>
      </SettingGroup>
      <SettingGroup title={common.relationships}>
        <SettingRow disabled={locked} label={txt.diagramSection.cardinalityNotation} description={fixed ?? txt.diagramSection.fullAddsACircleNext}>
          {select('notation', txt.diagramSection.cardinalityNotation, NOTATIONS, 'w-36')}
        </SettingRow>
        <SettingRow label={txt.diagramSection.whenHoveringOverARelationship} description={txt.diagramSection.whatAppearsNextToThe}>
          {select('edgeInfo', txt.diagramSection.relationshipInformation, EDGE_INFO)}
        </SettingRow>
      </SettingGroup>
      <SettingGroup title={txt.diagramSection.highlightColors} description={txt.diagramSection.whenYouHoverOverOr}>
        <SettingRow label={txt.diagramSection.parentTables} description={txt.diagramSection.theTablesItPointsTo}>
          <ColorField label={txt.diagramSection.parentTableColor} cssVar="--er-parent" value={d.parentColor} onChange={(parentColor) => set({ parentColor })} />
        </SettingRow>
        <SettingRow label={txt.diagramSection.childTables} description={txt.diagramSection.theTablesThatReferenceIt}>
          <ColorField label={txt.diagramSection.childTableColor} cssVar="--er-child" value={d.childColor} onChange={(childColor) => set({ childColor })} />
        </SettingRow>
      </SettingGroup>
      <SettingGroup title={txt.diagramSection.whenOpeningADiagram}>
        <SettingRow label={txt.diagramSection.direction} description={txt.diagramSection.howTablesAreLaidOut}>
          {select('direction', txt.diagramSection.directionWhenOpening, DIRECTIONS)}
        </SettingRow>
        <SettingRow label={txt.diagramSection.whatToShow} description={txt.diagramSection.theColumnsVisibleInEach}>
          {select('mode', txt.diagramSection.whatToShowWhenOpening, MODES)}
        </SettingRow>
      </SettingGroup>
    </div>
  )
}
