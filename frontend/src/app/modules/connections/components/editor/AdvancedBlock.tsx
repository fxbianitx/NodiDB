import { Field, Input, Switch } from '@/app/components/ui'
import type { ConnectionFormApi } from '../../hooks/useConnectionForm'
import FieldGrid from './FieldGrid'
import { common } from '@/app/i18n'
import { txt } from '../../i18n'

const toSeconds = (v: string) => Number(v.replace(/\D/g, ''))

/** Solo lectura, tiempos de espera y opciones propias del motor. */
export default function AdvancedBlock({ form }: { form: ConnectionFormApi }) {
  const { draft, errors } = form
  return (
    <div className="space-y-4">
      <div>
        <Switch label={common.readOnly} checked={draft.readOnly} onCheckedChange={(v) => form.setField('readOnly', v)} />
        <p className="mt-1 pl-9 text-[11px] text-faint">{txt.advancedBlock.blocksInsertUpdateDeleteAnd}</p>
      </div>
      <div className="grid grid-cols-6 gap-x-3">
        <Field label={txt.advancedBlock.connectTimeoutS} htmlFor="conn-timeout" error={errors.connectTimeoutSec} className="col-span-3">
          <Input id="conn-timeout" mono inputMode="numeric" value={String(draft.connectTimeoutSec || '')} invalid={!!errors.connectTimeoutSec} onChange={(e) => form.setField('connectTimeoutSec', toSeconds(e.target.value))} onBlur={() => form.blur('connectTimeoutSec')} />
        </Field>
        <Field label={txt.advancedBlock.queryTimeoutS} htmlFor="query-timeout" error={errors.queryTimeoutSec} className="col-span-3">
          <Input id="query-timeout" mono inputMode="numeric" placeholder={txt.advancedBlock.theOneInSettings} value={String(draft.queryTimeoutSec || '')} invalid={!!errors.queryTimeoutSec} onChange={(e) => form.setField('queryTimeoutSec', toSeconds(e.target.value))} onBlur={() => form.blur('queryTimeoutSec')} />
        </Field>
      </div>
      <FieldGrid fields={form.fields.advanced} form={form} />
    </div>
  )
}
