import { Check, Info, LoaderCircle, RotateCcw, Save, TriangleAlert, X } from 'lucide-react'
import { Button, Kbd } from '@/app/components/ui'
import { explain } from '@/app/modules/db-messages'
import { cn } from '@/app/utils/cn'
import type { EditPhase, RowEditor } from '../hooks/useRowEditor'
import { pendingRows } from '../state/rowEditsStore'
import { describeKey } from '../utils/rowEdits'
import { common } from '@/app/i18n'
import { txt } from '../i18n'

interface Props {
  editor: RowEditor
  /** Recargar la tabla (tras un conflicto o una fila borrada). */
  onReload: () => void
}

/** Códigos tras los que lo útil es recargar: la fila cambió o desapareció. */
const RELOAD_CODES = new Set(['CONFLICT', 'ROW_NOT_FOUND', 'ROW_NOT_UNIQUE'])

/** « (fila id = 5)», « (fila nueva)»… para decir qué falló. */
function failedLabel(phase: EditPhase): string {
  if (phase.kind !== 'error' || !phase.failed) return ''
  const f = phase.failed
  if (f.kind === 'insert') return txt.editBar.newRow
  if (f.kind === 'delete') return txt.editBar.whenDeleting(describeKey(f.del.key))
  return txt.editBar.row(describeKey(f.edit.key))
}

/**
 * Barra flotante sobre la rejilla: aparece con cambios sin guardar (de una o varias filas), dice si se guardó
 * (y se va sola) o por qué falló (y los cambios siguen ahí), y explica por qué una celda no se puede editar.
 */
export default function EditBar({ editor, onReload }: Props) {
  const { phase, changes, hint, offPage } = editor
  const rowCount = pendingRows(editor.edits)
  const { inserts, deletes } = editor.edits
  const saving = phase.kind === 'saving'
  const visible = changes > 0 || phase.kind === 'saved' || phase.kind === 'error' || hint
  if (!visible) return null
  const error = phase.kind === 'error' ? phase.error : null
  const explained = error && explain(error)
  return (
    <div className="pointer-events-none absolute inset-x-0 bottom-3 z-30 flex flex-col items-center gap-2 px-3">
      {hint && (
        <p role="status" className="pointer-events-auto flex max-w-xl items-center gap-2 rounded-md border border-border bg-panel px-3 py-1.5 text-[length:var(--fs-ui-sm)] text-muted shadow-lg">
          <Info size={13} className="shrink-0 text-info" />
          {hint}
        </p>
      )}
      {phase.kind === 'saved' && changes === 0 && (
        <p role="status" className="pointer-events-auto flex items-center gap-2 rounded-md border border-success/40 bg-panel px-3 py-1.5 text-[length:var(--fs-ui-sm)] text-success shadow-lg">
          <Check size={13} />
          {txt.editBar.saved(phase.rows - phase.deleted, phase.deleted)}
        </p>
      )}
      {(changes > 0 || error) && (
        <div
          role={error ? 'alert' : 'region'}
          aria-label={common.unsavedChanges}
          className={cn(
            'pointer-events-auto flex max-w-2xl flex-col gap-1.5 rounded-lg border bg-panel px-3 py-2 shadow-lg',
            error ? 'border-error/50' : 'border-warning/50',
          )}
        >
          {error && explained && (
            <div className="flex items-start gap-2 text-[length:var(--fs-ui-sm)]">
              <TriangleAlert size={14} className="mt-0.5 shrink-0 text-error" />
              <div className="min-w-0 flex-1">
                <p className="font-medium text-error">
                  {txt.editBar.notSaved}{failedLabel(phase)}: {explained.title}
                </p>
                {rowCount > 1 && <p className="text-[11px] text-faint">{txt.editBar.allOrNothingTheOther}</p>}
                <p className="text-muted">{explained.suggestion ?? error.message}</p>
                {explained.suggestion && error.message !== explained.explanation && <p className="truncate font-mono text-[11px] text-faint" title={error.message}>{error.message}</p>}
              </div>
              <button type="button" aria-label={txt.editBar.dismissNotice} onClick={editor.dismissError} className="cursor-pointer rounded p-0.5 text-faint hover:bg-hover hover:text-text">
                <X size={13} />
              </button>
            </div>
          )}
          {changes > 0 && (
            <div className="flex items-center gap-3">
              <span className="flex items-center gap-1.5 text-[length:var(--fs-ui-sm)] text-text">
                <span aria-hidden className="size-1.5 rounded-full bg-warning" />
                {txt.editBar.unsavedChanges(changes)}
                {rowCount > 1 && <span className="text-muted">{txt.editBar.inRows(rowCount)}</span>}
                {inserts.length > 0 && <span className="text-success">· {txt.editBar.newRows(inserts.length)}</span>}
                {deletes.length > 0 && <span className="text-error">· {txt.editBar.toDelete(deletes.length)}</span>}
                {offPage > 0 && <span className="text-muted">· {txt.editBar.onOtherPages(offPage)}</span>}
              </span>
              <span className="flex items-center gap-1.5">
                {error && RELOAD_CODES.has(error.code ?? '') && (
                  <Button size="sm" variant="ghost" onClick={onReload} disabled={saving}>
                    <RotateCcw size={12} />
                    {txt.editBar.reload}
                  </Button>
                )}
                <Button size="sm" variant="ghost" onClick={editor.discard} disabled={saving}>
                  {rowCount > 1 ? txt.editBar.discardAll : common.discard}
                </Button>
                <Button size="sm" variant="primary" onClick={editor.save} disabled={saving} aria-keyshortcuts="Meta+S Control+S">
                  {saving ? <LoaderCircle size={12} className="animate-spin" /> : <Save size={12} />}
                  {saving ? txt.editBar.saving : rowCount > 1 ? txt.editBar.saveAll : common.save}
                  {!saving && <Kbd shortcut="mod+s" className="ml-1 opacity-80" />}
                </Button>
              </span>
            </div>
          )}
        </div>
      )}
    </div>
  )
}
