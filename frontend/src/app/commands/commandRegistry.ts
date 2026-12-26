import type { LucideIcon } from 'lucide-react'
import { common } from '@/app/i18n'

export type CommandCategory = 'query' | 'view' | 'navigation' | 'connection' | 'settings'

export interface Command {
  id: string
  title: string
  category: CommandCategory
  /** Atajo neutral de plataforma ("mod+shift+f"). */
  shortcut?: string
  icon?: LucideIcon
  /** Términos extra para la búsqueda. */
  keywords?: string[]
  /** Si devuelve false el comando no está disponible ahora. */
  when?: () => boolean
  /** false = el atajo solo se muestra (lo gestiona otro componente, p. ej. Monaco). */
  bindGlobal?: boolean
  /** También disponible sin conexión, en la pantalla de conexiones. */
  global?: boolean
  run: () => void
}

const commands = new Map<string, Command>()

/** Nombre visible de la categoría (paleta y tabla de atajos). */
export const categoryLabel = (c: CommandCategory): string => common.commandCategories[c]

/** Registro central de comandos: cada módulo inscribe los suyos. */
export function registerCommands(list: Command[]): void {
  for (const c of list) commands.set(c.id, c)
}

export const getCommands = (): Command[] => [...commands.values()]

export const getAvailableCommands = (): Command[] => getCommands().filter((c) => c.when?.() ?? true)
