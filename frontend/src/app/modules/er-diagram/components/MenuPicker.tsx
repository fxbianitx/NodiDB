import { ChevronDown } from 'lucide-react'
import type { ReactNode } from 'react'
import { Button, DropdownMenu } from '@/app/components/ui'

export interface PickerOption<T extends string> {
  value: T
  label: string
  /** Texto corto para el botón (si no, el label). */
  short?: string
  icon?: ReactNode
}

interface Props<T extends string> {
  /** Nombre accesible y tooltip del botón. */
  title: string
  value: T
  options: PickerOption<T>[]
  onChange: (v: T) => void
}

/** Selector compacto: un botón con el valor actual que abre la lista de opciones. */
export default function MenuPicker<T extends string>({ title, value, options, onChange }: Props<T>) {
  const current = options.find((o) => o.value === value) ?? options[0]
  return (
    <DropdownMenu
      items={options.map((o) => ({ id: o.value, label: o.label, icon: o.icon, checked: o.value === value, onSelect: () => onChange(o.value) }))}
      trigger={
        <Button size="sm" variant="ghost" className="shrink-0 gap-1 whitespace-nowrap px-1.5" aria-label={`${title}: ${current.label}`} title={title}>
          {current.icon}
          <span>{current.short ?? current.label}</span>
          <ChevronDown size={11} className="text-muted" />
        </Button>
      }
    />
  )
}
