import { ChevronDown, Database, Layers, Network } from 'lucide-react'
import type { ReactNode } from 'react'
import { Button, DropdownMenu, IconButton } from '@/app/components/ui'
import { common } from '@/app/i18n'
import { txt } from '../i18n'

interface Props {
  databases: string[]
  database: string | null
  schemas: string[]
  schema: string | null
  onDatabaseChange: (db: string) => void
  onSchemaChange: (schema: string) => void
  onDiagram: () => void
}

function Picker({ label, icon, items, value, onChange }: { label: string; icon: ReactNode; items: string[]; value: string | null; onChange: (v: string) => void }) {
  return (
    <DropdownMenu
      items={items.map((d) => ({ id: d, label: d, checked: d === value, onSelect: () => onChange(d) }))}
      trigger={
        <Button size="sm" className="min-w-0 flex-1 justify-between font-mono" aria-label={label} title={label}>
          <span className="flex min-w-0 items-center gap-1.5">{icon}<span className="truncate">{value ?? '—'}</span></span>
          <ChevronDown size={12} className="shrink-0 text-muted" />
        </Button>
      }
    />
  )
}

/**
 * Qué se explora: base de datos y esquema (servidor = conexión activa, arriba).
 * El esquema solo aparece si hay más de uno (MySQL y SQLite no tienen).
 */
export default function DatabaseSelector({ databases, database, schemas, schema, onDatabaseChange, onSchemaChange, onDiagram }: Props) {
  return (
    <div className="flex items-center gap-1 px-2 pb-2">
      <Picker label={txt.databaseSelector.database} icon={<Database size={12} className="shrink-0" />} items={databases} value={database} onChange={onDatabaseChange} />
      {schemas.length > 1 && (
        <Picker label={txt.databaseSelector.schema} icon={<Layers size={12} className="shrink-0" />} items={schemas} value={schema} onChange={onSchemaChange} />
      )}
      <IconButton size="sm" label={common.viewSchemaDiagram} onClick={onDiagram} disabled={!schema}>
        <Network size={13} />
      </IconButton>
    </div>
  )
}
