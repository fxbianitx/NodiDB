import { getCommands } from '@/app/commands/commandRegistry'
import { SHORTCUTS } from '@/app/utils/shortcuts'
import type { BeforeMount, Monaco, OnMount } from '@monaco-editor/react'
import { useEffect, useRef, useState } from 'react'
import { useEditorNavStore } from '../state/editorNavStore'
import type { CursorPosition, QueryError } from '../types/query.types'
import { defineMonacoThemes } from '@/app/utils/monaco/defineThemes'
import { statementAtOffset } from '../utils/sqlScan'
import { isMac } from '@/app/utils/platform'

type Editor = Parameters<OnMount>[0]

export interface EditorCommands {
  run: () => void
  runCurrent: () => void
  format: () => void
  save: () => void
}

interface Options {
  tabId: string
  initialCursor: CursorPosition
  onCursorChange: (cursor: CursorPosition, selection?: string) => void
  commands: EditorCommands
  registerCompletion: (monaco: Monaco) => void
  error?: QueryError
}

/** Integración con Monaco: temas, atajos, cursor, sentencia resaltada y marcador de error. */
export function useMonacoEditor({ tabId, initialCursor, onCursorChange, commands, registerCompletion, error }: Options) {
  const [instance, setInstance] = useState<{ editor: Editor; monaco: Monaco } | null>(null)
  const commandsRef = useRef(commands)
  commandsRef.current = commands
  const cursorRef = useRef(onCursorChange)
  cursorRef.current = onCursorChange

  const beforeMount: BeforeMount = (monaco) => defineMonacoThemes(monaco)

  const onMount: OnMount = (editor, monaco) => {
    const mod = monaco.KeyMod.CtrlCmd
    editor.addCommand(mod | monaco.KeyCode.Enter, () => commandsRef.current.run())
    editor.addCommand(mod | monaco.KeyMod.Shift | monaco.KeyCode.Enter, () => commandsRef.current.runCurrent())
    editor.addCommand(mod | monaco.KeyMod.Shift | monaco.KeyCode.KeyF, () => commandsRef.current.format())
    editor.addCommand(mod | monaco.KeyCode.KeyS, () => commandsRef.current.save())
    // ⌘K abre la paleta también desde aquí: si no, el editor se la queda como principio de sus atajos de dos pasos.
    editor.addCommand(mod | monaco.KeyCode.KeyK, () => getCommands().find((c) => c.shortcut === SHORTCUTS.commandPalette)?.run())
    // Windows/Linux: F5 ejecuta, como en SSMS y DBeaver.
    if (!isMac()) editor.addCommand(monaco.KeyCode.F5, () => commandsRef.current.run())
    registerCompletion(monaco)

    const highlight = editor.createDecorationsCollection()
    const report = () => {
      const model = editor.getModel()
      const pos = editor.getPosition()
      if (!model || !pos) return
      const sel = editor.getSelection()
      const text = sel && !sel.isEmpty() ? model.getValueInRange(sel) : undefined
      cursorRef.current({ line: pos.lineNumber, column: pos.column }, text)
      const stmt = statementAtOffset(model.getValue(), model.getOffsetAt(pos))
      highlight.set(
        stmt
          ? [{ range: monaco.Range.fromPositions(model.getPositionAt(stmt.start), model.getPositionAt(stmt.end)), options: { className: 'current-statement', isWholeLine: false } }]
          : [],
      )
    }
    editor.setPosition({ lineNumber: initialCursor.line, column: initialCursor.column })
    editor.onDidChangeCursorPosition(report)
    editor.onDidChangeCursorSelection(report)
    editor.onDidChangeModelContent(report)
    report()
    editor.focus()
    setInstance({ editor, monaco })
  }

  // Subrayado ondulado rojo en la línea y posición del error.
  useEffect(() => {
    const model = instance?.editor.getModel()
    if (!instance || !model) return
    const { monaco } = instance
    if (!error?.line) return void monaco.editor.setModelMarkers(model, 'run', [])
    const col = error.position ?? 1
    const word = model.getWordAtPosition({ lineNumber: error.line, column: col })
    monaco.editor.setModelMarkers(model, 'run', [
      {
        severity: monaco.MarkerSeverity.Error,
        message: error.message,
        startLineNumber: error.line,
        startColumn: col,
        endLineNumber: error.line,
        endColumn: word?.endColumn ?? col + 1,
      },
    ])
  }, [instance, error])

  // "Ir al error": mueve el cursor a la posición pedida desde el panel de resultados.
  const request = useEditorNavStore((s) => s.request)
  useEffect(() => {
    if (!instance || !request || request.tabId !== tabId) return
    const position = { lineNumber: request.line, column: request.column }
    instance.editor.setPosition(position)
    instance.editor.revealPositionInCenter(position)
    instance.editor.focus()
  }, [request, instance, tabId])

  const insertText = (text: string) => {
    if (!instance) return
    const { editor } = instance
    const selection = editor.getSelection()
    if (!selection) return
    editor.executeEdits('insert-from-history', [{ range: selection, text, forceMoveMarkers: true }])
    editor.focus()
  }

  return { beforeMount, onMount, insertText }
}
