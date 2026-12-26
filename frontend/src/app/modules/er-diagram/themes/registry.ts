import type { ErTheme } from '@/app/modules/settings'
import { mysqlTheme } from './mysql'
import { nodidbTheme } from './nodidb'
import { ssmsTheme } from './ssms'
import type { DiagramTheme } from './types'

/** Todos los estilos de diagrama. Un Record: si falta alguno de ErTheme, TypeScript lo avisa. */
export const DIAGRAM_THEMES: Record<ErTheme, DiagramTheme> = {
  nodidb: nodidbTheme,
  ssms: ssmsTheme,
  mysql: mysqlTheme,
}
