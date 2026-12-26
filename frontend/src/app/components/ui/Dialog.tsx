import * as RD from '@radix-ui/react-dialog'
import { X } from 'lucide-react'
import type { ReactNode } from 'react'
import IconButton from './IconButton'
import { common } from '@/app/i18n'

interface DialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  title: string
  description?: string
  children?: ReactNode
  footer?: ReactNode
  /** Ancho en px (por defecto 440). */
  width?: number
  /** Cuerpo sin padding (para layouts propios). */
  bare?: boolean
  /** Posición vertical (por defecto centrado). */
  position?: 'center' | 'top'
  /** Sin cabecera visible (el título queda solo para lectores de pantalla). */
  headerless?: boolean
}

export default function Dialog({ open, onOpenChange, title, description, children, footer, width = 440, bare, position = 'center', headerless }: DialogProps) {
  return (
    <RD.Root open={open} onOpenChange={onOpenChange}>
      <RD.Portal>
        <RD.Overlay className="fixed inset-0 z-50 bg-overlay" />
        <RD.Content
          aria-describedby={undefined}
          style={{ width }}
          className={`fixed left-1/2 z-50 max-w-[92vw] -translate-x-1/2 rounded-md ${position === 'top' ? 'top-[20%]' : 'top-1/2 -translate-y-1/2'} border border-border bg-panel text-text shadow-[var(--shadow-dialog)] outline-none`}
        >
          {headerless && <RD.Title className="sr-only">{title}</RD.Title>}
          {!headerless && (
          <header className="flex h-9 items-center justify-between border-b border-border pl-3 pr-1.5">
            <RD.Title className="text-[length:var(--fs-ui)] font-semibold">{title}</RD.Title>
            <RD.Close asChild>
              <IconButton label={common.close} shortcut="esc" size="sm">
                <X size={14} />
              </IconButton>
            </RD.Close>
          </header>
          )}
          <div className={bare ? undefined : 'p-3'}>
            {description && (
              <RD.Description className="mb-2 text-[length:var(--fs-ui)] text-muted">{description}</RD.Description>
            )}
            {children}
          </div>
          {footer && (
            <footer className="flex justify-end gap-2 border-t border-border px-3 py-2">{footer}</footer>
          )}
        </RD.Content>
      </RD.Portal>
    </RD.Root>
  )
}
