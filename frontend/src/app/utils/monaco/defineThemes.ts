import type { Monaco } from '@monaco-editor/react'
import { MONACO_TOKENS, type MonacoToken } from '@/app/context/theme/themeTokens'
import { THEMES, type ThemeKind } from '@/app/context/theme/themes.registry'
import { cssColorToHex } from './cssColor'

type Palette = Record<MonacoToken, string>

/** Último recurso para formatos que cssColorToHex no entiende (color-mix, oklch…): lo pinta y lee el píxel. */
function viaCanvas(color: string): string {
  const ctx = document.createElement('canvas').getContext('2d', { willReadFrequently: true })
  if (!ctx) return '#000000'
  ctx.clearRect(0, 0, 1, 1)
  ctx.fillStyle = color
  ctx.fillRect(0, 0, 1, 1)
  const [r, g, b, a] = ctx.getImageData(0, 0, 1, 1).data
  return cssColorToHex(`rgba(${r}, ${g}, ${b}, ${a / 255})`) ?? '#000000'
}

/**
 * Monaco necesita colores concretos, no variables CSS: se leen del propio CSS del tema con un
 * elemento oculto que lleva su data-theme. Así el editor nunca se desincroniza de styles/themes/.
 */
function readPalette(themeId: string): Palette {
  const probe = document.createElement('div')
  probe.dataset.theme = themeId
  probe.style.display = 'none'
  document.body.append(probe)
  const palette = {} as Palette
  for (const token of MONACO_TOKENS) {
    probe.style.color = `var(${token})`
    const color = getComputedStyle(probe).color
    palette[token] = cssColorToHex(color) ?? viaCanvas(color)
  }
  probe.remove()
  return palette
}

const hex = (c: string) => c.replace('#', '')

function defineTheme(monaco: Monaco, id: string, kind: ThemeKind): void {
  const p = readPalette(id)
  monaco.editor.defineTheme(id, {
    base: kind === 'dark' ? 'vs-dark' : 'vs',
    inherit: true,
    rules: [
      { token: 'keyword.sql', foreground: hex(p['--syn-keyword']) },
      { token: 'string.sql', foreground: hex(p['--syn-string']) },
      { token: 'number.sql', foreground: hex(p['--syn-number']) },
      { token: 'comment.sql', foreground: hex(p['--syn-comment']), fontStyle: 'italic' },
      { token: 'predefined.sql', foreground: hex(p['--syn-function']) },
      { token: 'operator.sql', foreground: hex(p['--syn-operator']) },
      { token: 'identifier.sql', foreground: hex(p['--syn-identifier']) },
    ],
    colors: {
      'editor.background': p['--editor-bg'],
      'editor.foreground': p['--text'],
      'editor.selectionBackground': p['--editor-selection'],
      'editor.inactiveSelectionBackground': p['--editor-selection'],
      'editor.lineHighlightBackground': '#00000000',
      'editor.lineHighlightBorder': '#00000000',
      'editorCursor.foreground': p['--editor-cursor'],
      'editorLineNumber.foreground': p['--editor-line-number'],
      'editorLineNumber.activeForeground': p['--editor-line-number-active'],
      'editorGutter.background': p['--editor-bg'],
      'editorWidget.background': p['--editor-widget-bg'],
      'editorWidget.border': p['--border'],
      'editorSuggestWidget.background': p['--editor-widget-bg'],
      'editorSuggestWidget.border': p['--border'],
      'editorSuggestWidget.selectedBackground': p['--bg-hover'],
      'editorSuggestWidget.highlightForeground': p['--accent'],
      'focusBorder': p['--accent'],
      'scrollbarSlider.background': `${p['--scrollbar-thumb'].slice(0, 7)}99`,
      'scrollbarSlider.hoverBackground': p['--text-faint'],
    },
  })
}

/** Registra en Monaco un tema por cada tema de la app, con el mismo id (p. ej. "nodidb-dark"). */
export function defineMonacoThemes(monaco: Monaco): void {
  for (const t of THEMES) defineTheme(monaco, t.id, t.kind)
}
