import * as RS from '@radix-ui/react-select'
import { Check, ChevronDown } from 'lucide-react'
import { cn } from '@/app/utils/cn'
import { controlHeight, disabledStyles, focusRing, menuContent, menuItem, type Size } from './styles'

export interface SelectOption {
  value: string
  label: string
  disabled?: boolean
}

interface SelectProps {
  value?: string
  onValueChange?: (value: string) => void
  options: SelectOption[]
  placeholder?: string
  size?: Size
  disabled?: boolean
  className?: string
  'aria-label'?: string
}

export default function Select({
  options,
  placeholder,
  size = 'md',
  className,
  disabled,
  'aria-label': ariaLabel,
  ...root
}: SelectProps) {
  return (
    <RS.Root disabled={disabled} {...root}>
      <RS.Trigger
        aria-label={ariaLabel}
        className={cn(
          'inline-flex w-full items-center justify-between gap-2 whitespace-nowrap rounded border border-border bg-bg px-2',
          'text-text transition-colors hover:bg-hover/40 data-[placeholder]:text-faint cursor-pointer',
          controlHeight[size],
          focusRing,
          disabledStyles,
          className,
        )}
      >
        <span className="min-w-0 truncate">
          <RS.Value placeholder={placeholder} />
        </span>
        <RS.Icon>
          <ChevronDown size={13} className="text-muted" />
        </RS.Icon>
      </RS.Trigger>
      <RS.Portal>
        <RS.Content
          position="popper"
          sideOffset={4}
          collisionPadding={8}
          className={cn(menuContent, 'flex max-h-[var(--radix-select-content-available-height)] min-w-[var(--radix-select-trigger-width)] flex-col')}
        >
          <RS.Viewport className="min-h-0 overflow-y-auto">
            {options.map((o) => (
              <RS.Item key={o.value} value={o.value} disabled={o.disabled} className={menuItem}>
                <RS.ItemText>{o.label}</RS.ItemText>
                <RS.ItemIndicator className="ml-auto">
                  <Check size={13} className="text-accent-text" />
                </RS.ItemIndicator>
              </RS.Item>
            ))}
          </RS.Viewport>
        </RS.Content>
      </RS.Portal>
    </RS.Root>
  )
}
