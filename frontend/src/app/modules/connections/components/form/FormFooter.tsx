import { Check, Loader2, Plug, X } from 'lucide-react'
import { Button, Tooltip } from '@/app/components/ui'
import { DbMessageCard, explain } from '@/app/modules/db-messages'
import type { TestState } from '../../types/form.types'
import { common } from '@/app/i18n'
import { txt } from '../../i18n'

interface Props {
  test: TestState
  saving: boolean
  connecting: boolean
  dirty: boolean
  isEditing: boolean
  onTest: () => void
  onSave: () => void
  onConnect: () => void
}

function TestResult({ test }: { test: TestState }) {
  if (test.status === 'success')
    return <span className="flex min-w-0 items-center gap-1 truncate text-[length:var(--fs-ui-sm)] text-success"><Check size={13} className="shrink-0" />{txt.formFooter.works} {test.latencyMs} ms · {test.serverVersion}</span>
  if (test.status === 'error')
    return (
      <Tooltip content={<DbMessageCard message={test.error} className="max-w-md border-0 bg-transparent p-1" />} side="top">
        <span className="flex min-w-0 cursor-help items-center gap-1 text-[length:var(--fs-ui-sm)] text-error">
          <X size={13} className="shrink-0" />
          <span className="truncate"><span className="font-medium">{explain(test.error).title}</span> · {test.message}</span>
        </span>
      </Tooltip>
    )
  return null
}

/** Barra inferior del editor: probar, guardar y conectar. */
export default function FormFooter({ test, saving, connecting, dirty, isEditing, onTest, onSave, onConnect }: Props) {
  return (
    <div className="flex w-full items-center justify-between gap-3">
      <div className="flex min-w-0 items-center gap-3">
        <Button onClick={onTest} disabled={test.status === 'testing'}>
          {test.status === 'testing' && <Loader2 size={12} className="animate-spin" />}
          {txt.formFooter.testConnection}
        </Button>
        <TestResult test={test} />
      </div>
      <div className="flex shrink-0 items-center gap-2">
        {dirty && isEditing && <span className="text-[11px] text-faint">{common.unsavedChanges}</span>}
        <Button onClick={onSave} disabled={saving || (isEditing && !dirty)}>{common.save}</Button>
        <Button variant="primary" onClick={onConnect} disabled={saving || connecting}>
          {connecting ? <Loader2 size={13} className="animate-spin" /> : <Plug size={13} />}
          {dirty || !isEditing ? txt.formFooter.saveAndConnect : txt.formFooter.connect}
        </Button>
      </div>
    </div>
  )
}
