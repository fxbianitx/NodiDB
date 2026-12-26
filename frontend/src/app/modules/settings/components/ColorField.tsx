import { RotateCcw } from 'lucide-react'
import { useEffect, useState } from 'react'
import { IconButton } from '@/app/components/ui'
import { useTheme } from '@/app/context/theme/useTheme'
import { txt } from '../i18n'

interface Props {
  label: string
  /** Variable CSS del tema que se personaliza (p. ej. --er-parent). */
  cssVar: string
  /** Color elegido; null = el del tema. */
  value: string | null
  onChange: (color: string | null) => void
}

/** Lee el color actual de la variable (ya con el tema aplicado) para mostrarlo en el selector. */
const current = (cssVar: string) => getComputedStyle(document.documentElement).getPropertyValue(cssVar).trim() || '#888888'

/** Selector de color con "Restablecer" (vuelve al color del tema). */
export default function ColorField({ label, cssVar, value, onChange }: Props) {
  const [shown, setShown] = useState(() => value ?? current(cssVar))
  const { themeId } = useTheme()
  // Al cambiar de tema se relee en el siguiente frame: el data-theme nuevo se aplica después de este efecto.
  useEffect(() => {
    const frame = requestAnimationFrame(() => setShown(value ?? current(cssVar)))
    return () => cancelAnimationFrame(frame)
  }, [value, cssVar, themeId])
  return (
    <div className="flex items-center gap-1.5">
      {value && <IconButton label={txt.colorField.resetToThemeColor} size="sm" onClick={() => onChange(null)}><RotateCcw size={12} /></IconButton>}
      <span className="font-mono text-[11px] text-muted">{value ? shown : txt.colorField.fromTheme}</span>
      <input
        type="color"
        aria-label={label}
        value={/^#[0-9a-f]{6}$/i.test(shown) ? shown : '#888888'}
        onChange={(e) => onChange(e.target.value)}
        className="h-6 w-9 cursor-pointer rounded border border-border bg-bg p-0.5"
      />
    </div>
  )
}
