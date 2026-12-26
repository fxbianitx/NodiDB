/**
 * Tokens que todo tema debe definir en su archivo de src/styles/themes/. El resto (rejilla, conexión,
 * diagrama, editor, sombras…) tiene un valor derivado en src/styles/tokens.css que el tema puede redefinir.
 */
export const REQUIRED_THEME_TOKENS = [
  // Superficies
  '--bg', '--bg-sidebar', '--bg-panel', '--bg-hover', '--bg-active', '--border',
  // Texto
  '--text', '--text-muted', '--text-faint',
  // Acento
  '--accent', '--accent-hover', '--accent-soft', '--accent-fg', '--accent-text',
  // Estados
  '--success', '--warning', '--info', '--error', '--error-text', '--error-soft',
  // Conexión (el resto sale de los estados)
  '--conn-orange', '--conn-purple',
  // Rejilla de resultados
  '--cell-number', '--cell-date', '--cell-bool', '--cell-json', '--cell-secret',
  // Diagrama ER
  '--er-parent', '--er-child',
  // Sintaxis SQL
  '--syn-keyword', '--syn-string', '--syn-number', '--syn-comment', '--syn-function',
] as const

/** Colores que lee Monaco (necesita valores concretos, no variables). */
export const MONACO_TOKENS = [
  '--editor-bg', '--text', '--text-muted', '--text-faint', '--bg-panel', '--bg-hover', '--border', '--accent',
  '--editor-selection', '--editor-cursor', '--editor-line-number', '--editor-line-number-active', '--editor-widget-bg', '--scrollbar-thumb',
  '--syn-keyword', '--syn-string', '--syn-number', '--syn-comment', '--syn-function', '--syn-operator', '--syn-identifier',
] as const

export type MonacoToken = (typeof MONACO_TOKENS)[number]
