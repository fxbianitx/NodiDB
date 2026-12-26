import { Check } from 'lucide-react'
import { cn } from '@/app/utils/cn'
import { connectionColorVar } from '@/app/utils/connection'
import { COLOR_LABELS } from '../../constants/colors'
import type { ConnectionColor } from '../../types/connection.types'
import { txt } from '../../i18n'

const COLORS = Object.keys(COLOR_LABELS) as ConnectionColor[]

export default function ColorPicker({ value, onChange }: { value: ConnectionColor; onChange: (c: ConnectionColor) => void }) {
  return (
    <div role="radiogroup" aria-label={txt.colorPicker.color} className="flex gap-2">
      {COLORS.map((c) => (
        <button
          key={c}
          type="button"
          role="radio"
          aria-checked={c === value}
          aria-label={COLOR_LABELS[c]}
          title={COLOR_LABELS[c]}
          onClick={() => onChange(c)}
          style={{ backgroundColor: connectionColorVar(c) }}
          className={cn(
            'flex h-[18px] w-[18px] cursor-pointer items-center justify-center rounded-full outline-none',
            'focus-visible:ring-1 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-panel',
            c === value && 'ring-1 ring-text ring-offset-2 ring-offset-panel',
          )}
        >
          {c === value && <Check size={11} strokeWidth={3} className="text-on-solid" />}
        </button>
      ))}
    </div>
  )
}
