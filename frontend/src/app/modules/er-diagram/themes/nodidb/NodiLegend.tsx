import { Eye, KeyRound, Link2 } from 'lucide-react'
import { useDiagramSettings } from '@/app/modules/settings'
import { ER_TONE_COLORS } from '../../constants/er.constants'
import { LegendItem as Item, ToneLegendItems } from '../legendParts'
import { common } from '@/app/i18n'
import { txt } from '../../i18n'

function Line({ dashed, color = 'var(--er-line)', width = 1.25 }: { dashed?: boolean; color?: string; width?: number }) {
  return (
    <svg width="44" height="14" aria-hidden className="shrink-0">
      <line x1="2" y1="7" x2="42" y2="7" stroke={color} strokeWidth={width} strokeDasharray={dashed ? '5 4' : undefined} />
    </svg>
  )
}

/** Extremos de una relación: izquierda = padre, derecha = hija. */
function Ends({ child = 'many', optional = false }: { child?: 'many' | 'one'; optional?: boolean }) {
  const c = 'var(--er-line)'
  return (
    <svg width="44" height="14" aria-hidden className="shrink-0">
      <line x1={optional ? 13 : 2} y1="7" x2="42" y2="7" stroke={c} strokeWidth="1.25" />
      {optional && <circle cx="7" cy="7" r="3.5" stroke={c} strokeWidth="1.5" fill="none" />}
      <line x1={optional ? 15 : 7} y1="2" x2={optional ? 15 : 7} y2="12" stroke={c} strokeWidth="1.5" />
      {child === 'many'
        ? <path d="M 30 7 L 42 2 M 30 7 L 42 7 M 30 7 L 42 12" stroke={c} strokeWidth="1.5" fill="none" />
        : <line x1="36" y1="2" x2="36" y2="12" stroke={c} strokeWidth="1.5" />}
    </svg>
  )
}

export default function NodiLegend() {
  const { notation } = useDiagramSettings()
  return (
    <>
      <Item symbol={<KeyRound size={12} className="text-warning" />}>{common.primaryKeyPk}</Item>
      <Item symbol={<Link2 size={12} className="text-info" />}>{common.foreignKeyFk}</Item>
      <Item symbol={<Ends />}>{txt.nodiLegend.n1ToManyTheBar}</Item>
      <Item symbol={<Ends child="one" />}>{txt.nodiLegend.n1To1TheFk}</Item>
      {notation === 'full' && <Item symbol={<Ends optional />}>{txt.nodiLegend.theCircleNextToThe}</Item>}
      <Item symbol={<Line />}>{txt.nodiLegend.requiredFkNotNull}</Item>
      <Item symbol={<Line dashed />}>{txt.nodiLegend.optionalFkAllowsNull}</Item>
      <ToneLegendItems swatch={(t) => <Line color={ER_TONE_COLORS[t]} width={2} />} />
      <Item symbol={<span className="flex h-4 w-8 items-center justify-center rounded border border-dashed border-border"><Eye size={10} /></span>}>{common.view}</Item>
    </>
  )
}
