import { useEffect } from 'react'
import { usePaletteStore } from '../state/paletteStore'
import { OPEN_COMMAND_PALETTE_EVENT } from '@/app/utils/appEvents'

/** Estado de apertura de la paleta; escucha el evento que emiten ⌘K y la caja de búsqueda de la TitleBar. */
export function useCommandPalette() {
  const open = usePaletteStore((s) => s.open)
  const setOpen = usePaletteStore((s) => s.setOpen)
  const toggle = usePaletteStore((s) => s.toggle)

  useEffect(() => {
    window.addEventListener(OPEN_COMMAND_PALETTE_EVENT, toggle)
    return () => window.removeEventListener(OPEN_COMMAND_PALETTE_EVENT, toggle)
  }, [toggle])

  return { open, setOpen }
}
