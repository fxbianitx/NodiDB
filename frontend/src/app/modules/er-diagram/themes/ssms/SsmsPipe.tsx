import { ER_TONE_COLORS } from '../../constants/er.constants'
import type { ErTone } from '../../types/er.types'

/** SQL Server dibuja la relación como un "tubo": dos líneas grises con el interior claro. */
export default function SsmsPipe({ path, tone }: { path: string; tone: ErTone }) {
  const strong = tone !== 'normal'
  return (
    <g className="pointer-events-none">
      <path d={path} fill="none" stroke={strong ? ER_TONE_COLORS[tone] : 'var(--ssms-pipe)'} strokeWidth={4.6} />
      <path d={path} fill="none" stroke={strong ? `color-mix(in srgb, ${ER_TONE_COLORS[tone]} 22%, var(--ssms-paper))` : 'var(--ssms-pipe-core)'} strokeWidth={2.4} />
    </g>
  )
}
