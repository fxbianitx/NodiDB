import { Field, Input, Select } from '@/app/components/ui'
import type { ConnectionEnvironment } from '@/app/context/connection/connection.types'
import { ENVIRONMENT_ORDER, ENVIRONMENTS } from '@/app/utils/connection'
import type { ConnectionFormApi } from '../../hooks/useConnectionForm'
import ColorPicker from '../form/ColorPicker'
import FolderField from '../form/FolderField'
import { common } from '@/app/i18n'
import { txt } from '../../i18n'
import { perLocale } from '@/app/i18n'

const environmentOptions = perLocale(() => ENVIRONMENT_ORDER.map((e) => ({ value: e, label: ENVIRONMENTS[e].label })))

/** Nombre, entorno, color y carpeta: cómo se ve la conexión y con cuánto cuidado se trata. */
export default function GeneralBlock({ form, folders }: { form: ConnectionFormApi; folders: string[] }) {
  const { draft, errors } = form
  return (
    <div className="grid grid-cols-6 gap-x-3 gap-y-3.5">
      <Field label={common.nameRequired} htmlFor="conn-name" error={errors.name} className="col-span-6">
        <Input id="conn-name" autoFocus={!form.isEditing} placeholder={txt.generalBlock.exampleName(form.engine.name)} value={draft.name} invalid={!!errors.name} onChange={(e) => form.setField('name', e.target.value)} onBlur={() => form.blur('name')} />
      </Field>
      <Field label={txt.generalBlock.environment} className="col-span-3" hint={ENVIRONMENTS[draft.environment].description}>
        <Select size="sm" aria-label={txt.generalBlock.environment} value={draft.environment} options={environmentOptions()} onValueChange={(v) => form.setField('environment', v as ConnectionEnvironment)} />
      </Field>
      <Field label={common.folder} className="col-span-3">
        <FolderField value={draft.folder} folders={folders} onChange={(f) => form.setField('folder', f)} />
      </Field>
      <Field label={txt.generalBlock.color} className="col-span-6">
        <div className="flex h-7 items-center">
          <ColorPicker value={draft.color} onChange={(c) => form.setField('color', c)} />
        </div>
      </Field>
    </div>
  )
}
