// API pública del módulo command-palette: lo único que otros módulos pueden importar.
import './commands/paletteCommands'

export { default as CommandPalette } from './components/CommandPalette'
export type { TableRef } from './types/palette.types'
