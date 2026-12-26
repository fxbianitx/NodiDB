import Editor, { type BeforeMount, type OnMount } from '@monaco-editor/react'
import { Loader2 } from 'lucide-react'
// Monaco local (sin descargarlo de internet).
import '@/app/utils/monaco/setupMonaco'
import type { ThemeId } from '@/app/context/theme/themes.registry'

interface SqlEditorProps {
  /** Identifica el modelo de Monaco (uno por pestaña). */
  path: string
  value: string
  onChange: (value: string) => void
  /** Tema de color de la app; Monaco tiene uno con el mismo id. */
  theme: ThemeId
  editor: { fontSize: number; tabSize: number; wordWrap: boolean; lineNumbers: boolean; minimap: boolean }
  beforeMount: BeforeMount
  onMount: OnMount
}

export default function SqlEditor({ path, value, onChange, theme, editor, beforeMount, onMount }: SqlEditorProps) {
  return (
    <Editor
      path={path}
      language="sql"
      value={value}
      theme={theme}
      beforeMount={beforeMount}
      onMount={onMount}
      onChange={(v) => onChange(v ?? '')}
      loading={<Loader2 size={16} className="animate-spin text-muted" />}
      options={{
        fontFamily: "'JetBrains Mono', ui-monospace, monospace",
        fontSize: editor.fontSize,
        lineNumbers: editor.lineNumbers ? 'on' : 'off',
        minimap: { enabled: editor.minimap },
        padding: { top: 8 },
        scrollBeyondLastLine: false,
        wordWrap: editor.wordWrap ? 'on' : 'off',
        automaticLayout: true,
        renderLineHighlight: 'none',
        overviewRulerLanes: 0,
        hideCursorInOverviewRuler: true,
        suggestOnTriggerCharacters: true,
        quickSuggestions: { other: true, comments: false, strings: false },
        tabSize: editor.tabSize,
        fixedOverflowWidgets: true,
      }}
    />
  )
}
