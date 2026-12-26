export type Density = 'compact' | 'normal'

export interface EditorSettings {
  fontSize: number
  tabSize: 2 | 4
  wordWrap: boolean
  lineNumbers: boolean
  minimap: boolean
}

export interface QuerySettings {
  /** null = sin límite. */
  defaultRowLimit: number | null
  queryTimeoutSec: number
  /** Confirmar escrituras (INSERT, UPDATE, DDL…) en conexiones de producción. */
  confirmProduction: boolean
  /** Confirmar, en cualquier entorno, DELETE/UPDATE sin WHERE, DROP y TRUNCATE. */
  confirmDestructive: boolean
  /** Antes de un SELECT en producción o preproducción, mirar el plan y avisar si recorre muchas filas. */
  warnHeavyQueries: boolean
  /** Filas recorridas sin índice a partir de las que se avisa. */
  heavyQueryRows: number
  saveHistory: boolean
  maxHistory: number
}

export interface UpdateSettings {
  /** Buscar versiones nuevas al abrir la app (y cada pocas horas) y avisar. */
  autoCheck: boolean
}

/** Rejilla de resultados y visor de tablas. */
export interface GridSettings {
  /** Colorear cada valor según su tipo (número, fecha, booleano, JSON). */
  typeColors: boolean
  /** Filas alternas con un fondo un poco distinto. */
  zebra: boolean
}

/**
 * Notación de cardinalidad del diagrama ER:
 * full = barra / pata de gallo + círculo de "opcional" en el padre; simple = sin círculo.
 */
export type ErNotation = 'full' | 'simple'
/** Qué se muestra al pasar el ratón por una relación. */
export type ErEdgeInfo = 'full' | 'type' | 'off'

/** Estilo visual del diagrama: el propio de NodiDB o uno que imita a otra herramienta. */
export type ErTheme = 'nodidb' | 'ssms' | 'mysql'

/** Datos de cada estilo para los Ajustes (el dibujo vive en el módulo er-diagram, en themes/). */
export interface ErThemeInfo {
  id: ErTheme
  label: string
  description: string
  /** Explicación que se muestra al elegirlo. */
  note?: string
  /** La notación de cardinalidad la impone el estilo (no se puede cambiar). */
  fixedNotation: boolean
}

export interface DiagramSettings {
  /** Estilo visual; los que imitan a otra herramienta fijan la notación (ver ER_THEMES). */
  theme: ErTheme
  notation: ErNotation
  edgeInfo: ErEdgeInfo
  /** Colores de dirección; null = el del tema. */
  parentColor: string | null
  childColor: string | null
  /** Cómo se abre un diagrama nuevo. */
  direction: 'RIGHT' | 'DOWN'
  mode: 'all' | 'keys' | 'tables'
}

export interface AppSettings {
  density: Density
  uiFontSize: number
  /** Zoom de la ventana como en VS Code: 0 = 100 %, cada nivel ×1,2 (ver utils/zoom.ts). Lo comparten todas las ventanas. */
  zoomLevel: number
  editor: EditorSettings
  queries: QuerySettings
  grid: GridSettings
  diagram: DiagramSettings
  updates: UpdateSettings
}

export type SettingsSection = 'appearance' | 'diagram' | 'editor' | 'queries' | 'agents' | 'shortcuts' | 'about'
