import Editor from '@monaco-editor/react'
import { Loader2 } from 'lucide-react'
// Monaco local (sin descargarlo de internet).
import '@/app/utils/monaco/setupMonaco'
import type { ThemeId } from '@/app/context/theme/themes.registry'
import { defineMonacoThemes } from '@/app/utils/monaco/defineThemes'

export default function DdlEditor({ value, theme }: { value: string; theme: ThemeId }) {
  return (
    <Editor
      language="sql"
      value={value}
      theme={theme}
      beforeMount={defineMonacoThemes}
      loading={<Loader2 size={16} className="animate-spin text-muted" />}
      options={{
        readOnly: true,
        domReadOnly: true,
        fontFamily: "'JetBrains Mono', ui-monospace, monospace",
        fontSize: 13,
        minimap: { enabled: false },
        padding: { top: 8 },
        scrollBeyondLastLine: false,
        automaticLayout: true,
        renderLineHighlight: 'none',
        overviewRulerLanes: 0,
      }}
    />
  )
}
