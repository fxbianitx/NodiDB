import { toast } from 'sonner'
import { Button, Dialog, Field, Input, Select } from '@/app/components/ui'
import { useState } from 'react'
import { NEW_FOLDER_VALUE } from '../constants/saved.constants'
import { saveQueryToLibrary, useSavedQueries } from '../hooks/useSavedQueries'
import { useSavedDialogsStore } from '../state/savedDialogsStore'
import type { SavedQuery } from '../types/saved-query.types'
import SaveQueryDialog from './SaveQueryDialog'
import { common } from '@/app/i18n'
import { txt } from '../i18n'

function MoveForm({ query, folders, onCancel, onConfirm }: { query: SavedQuery; folders: string[]; onCancel: () => void; onConfirm: (folder: string) => void }) {
  const [choice, setChoice] = useState(query.folder)
  const [custom, setCustom] = useState('')
  const target = choice === NEW_FOLDER_VALUE ? custom.trim() : choice
  return (
    <Dialog open onOpenChange={(o) => !o && onCancel()} title={common.moveToFolder} footer={<><Button size="sm" onClick={onCancel}>{common.cancel}</Button><Button size="sm" variant="primary" disabled={!target} onClick={() => onConfirm(target)}>{common.move}</Button></>}>
      <div className="space-y-3">
        <Field label={txt.savedQueryDialogs.folderFor(query.name)}>
          <Select aria-label={common.folder} value={choice} onValueChange={setChoice} options={[...folders.map((f) => ({ value: f, label: f })), { value: NEW_FOLDER_VALUE, label: common.newFolderOption }]} />
        </Field>
        {choice === NEW_FOLDER_VALUE && <Input autoFocus aria-label={common.newFolder} placeholder={common.folderName} value={custom} onChange={(e) => setCustom(e.target.value)} />}
      </div>
    </Dialog>
  )
}

/** Diálogos del módulo, montados una vez a nivel de app: guardar, eliminar y mover. */
export default function SavedQueryDialogs() {
  const { save, deleting, moving, closeSave, askDelete, askMove } = useSavedDialogsStore()
  const s = useSavedQueries()
  return (
    <>
      {save && (
        <SaveQueryDialog
          request={save}
          folders={s.folders}
          onCancel={closeSave}
          onSave={async (draft) => {
            try {
              const saved = await saveQueryToLibrary(draft)
              closeSave()
              toast.success(txt.savedQueryDialogs.querySaved(saved.name))
              save.onSaved?.(saved)
            } catch (e) {
              toast.error(e instanceof Error ? e.message : common.saveFailed)
            }
          }}
        />
      )}
      <Dialog
        open={deleting !== null}
        onOpenChange={(o) => !o && askDelete(null)}
        title={txt.savedQueryDialogs.deleteQuery}
        description={deleting ? txt.savedQueryDialogs.deleteThisCantBeUndone(deleting.name) : undefined}
        footer={<><Button size="sm" onClick={() => askDelete(null)}>{common.cancel}</Button><Button size="sm" variant="primary" onClick={() => { const q = deleting; askDelete(null); if (q) void s.remove(q) }}>{common.delete}</Button></>}
      />
      {moving && <MoveForm query={moving} folders={s.folders} onCancel={() => askMove(null)} onConfirm={(f) => { const q = moving; askMove(null); void s.move(q, f) }} />}
    </>
  )
}
