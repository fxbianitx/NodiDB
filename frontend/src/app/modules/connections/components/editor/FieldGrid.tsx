import type { FieldDef } from '../../engines/engine.types'
import type { ConnectionFormApi } from '../../hooks/useConnectionForm'
import FieldControl from './FieldControl'

const SPAN: Record<NonNullable<FieldDef['span']>, string> = {
  2: 'col-span-2',
  3: 'col-span-3',
  4: 'col-span-4',
  6: 'col-span-6',
}

/** Rejilla de 6 columnas con los campos que define el motor. */
export default function FieldGrid({ fields, form }: { fields: FieldDef[]; form: ConnectionFormApi }) {
  if (fields.length === 0) return null
  return (
    <div className="grid grid-cols-6 gap-x-3 gap-y-3.5">
      {fields.map((f) => (
        <div key={f.key} className={SPAN[f.span ?? 6]}>
          <FieldControl field={f} form={form} />
        </div>
      ))}
    </div>
  )
}
