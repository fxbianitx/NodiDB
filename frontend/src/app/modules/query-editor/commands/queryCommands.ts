import { AlignLeft, ListTree, Play, PlayCircle, Save } from 'lucide-react'
import { registerCommands } from '@/app/commands/commandRegistry'
import { SHORTCUTS } from '@/app/utils/shortcuts'
import { getActiveEditor } from '../state/activeEditor'
import { txt } from '../i18n'

const hasEditor = () => getActiveEditor() !== null

// bindGlobal: false → los atajos los gestiona Monaco; aquí solo se muestran y se ejecutan desde la paleta.
registerCommands([
  { id: 'run-query', get title() { return txt.queryCommands.runQuery }, category: 'query', icon: Play, shortcut: SHORTCUTS.runQuery, bindGlobal: false, when: hasEditor, run: () => getActiveEditor()?.run() },
  { id: 'run-current', get title() { return txt.queryCommands.runCurrentStatement }, category: 'query', icon: PlayCircle, shortcut: SHORTCUTS.runCurrent, bindGlobal: false, when: hasEditor, run: () => getActiveEditor()?.runCurrent() },
  { id: 'explain-plan', get title() { return txt.queryCommands.explainExecutionPlan }, category: 'query', icon: ListTree, when: () => getActiveEditor()?.canExplain() ?? false, run: () => getActiveEditor()?.explain() },
  { id: 'format-sql', get title() { return txt.queryCommands.formatSql }, category: 'query', icon: AlignLeft, shortcut: SHORTCUTS.formatSql, bindGlobal: false, when: hasEditor, run: () => getActiveEditor()?.format() },
  { id: 'save-query', get title() { return txt.queryCommands.saveQuery }, category: 'query', icon: Save, shortcut: SHORTCUTS.saveQuery, bindGlobal: false, when: hasEditor, run: () => getActiveEditor()?.save() },
])
