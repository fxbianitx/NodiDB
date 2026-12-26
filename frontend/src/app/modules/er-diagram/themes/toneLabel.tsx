import { ER_TONE_COLORS } from '../constants/er.constants'
import type { ErTone } from '../types/er.types'
import { txt } from '../i18n'

/** Etiqueta «padre» / «hija» que la tabla muestra mientras está resaltada. */
export function ToneLabel({ tone, className }: { tone: ErTone; className?: string }) {
  if (tone !== 'parent' && tone !== 'child') return null
  return (
    <span className={className} style={{ color: ER_TONE_COLORS[tone] }}>
      {tone === 'parent' ? txt.toneLabel.parent : txt.toneLabel.child}
    </span>
  )
}

/** Color del borde de la tabla según selección y resaltado (null = el normal del estilo). */
export function highlightColor(tone: ErTone, selected: boolean, selectedColor: string): string | null {
  if (selected) return selectedColor
  return tone === 'parent' || tone === 'child' ? ER_TONE_COLORS[tone] : null
}
