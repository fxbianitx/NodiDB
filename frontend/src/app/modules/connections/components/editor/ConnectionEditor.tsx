import { useState, type ReactNode } from 'react'
import { TriangleAlert } from 'lucide-react'
import { useConnectionForm, type ConnectionFormApi } from '../../hooks/useConnectionForm'
import { useConnections } from '../../hooks/useConnections'
import { forceHome } from '../../state/connectionHomeStore'
import type { Connection, ConnectionDraft, DbEngine } from '../../types/connection.types'
import type { FormSection } from '../../types/form.types'
import FormFooter from '../form/FormFooter'
import ProductionNotice from '../form/ProductionNotice'
import AdvancedBlock from './AdvancedBlock'
import AuthBlock from './AuthBlock'
import EditorHeader from './EditorHeader'
import EditorSection from './EditorSection'
import EditorTabs, { type EditorTab } from './EditorTabs'
import FieldGrid from './FieldGrid'
import GeneralBlock from './GeneralBlock'
import UrlImport from './UrlImport'
import { txt } from '../../i18n'

interface Props {
  initial?: Connection | null
  seed?: Connection | null
  engine?: DbEngine
  folder?: string
  /** Lo ya escrito antes de cambiar de motor. */
  carried?: ConnectionDraft
}

interface Panel extends EditorTab {
  title: string
  description: string
  content: ReactNode
}

/** Editor de una conexión por pestañas; cada motor decide qué pestañas y campos hay. */
export default function ConnectionEditor({ initial, seed, engine, folder, carried }: Props) {
  const form = useConnectionForm({ initial, seed, engine, folder, carried })
  const c = useConnections()
  const [tab, setTab] = useState<FormSection>('general')
  const [connecting, setConnecting] = useState(false)
  const panels = buildPanels(form, c.folders)
  const current = panels.find((p) => p.id === tab) ?? panels[0]

  /** Valida; si hay errores, abre la primera pestaña que los tiene. */
  const run = async (action: () => Promise<unknown>) => {
    const failing = form.firstErrorSection()
    if (failing) return setTab(failing)
    await action()
  }

  const save = () =>
    run(async () => {
      const saved = await form.save()
      if (saved && !initial) forceHome({ kind: 'edit', id: saved.id })
    })

  const connect = () =>
    run(async () => {
      setConnecting(true)
      try {
        await form.connect()
      } finally {
        setConnecting(false)
      }
    })

  return (
    <div className="flex h-full flex-col">
      <EditorHeader
        form={form}
        onChangeEngine={initial ? undefined : () => forceHome({ kind: 'gallery', folder: form.draft.folder, changing: form.draft })}
        onDuplicate={initial ? () => void c.duplicate(initial) : undefined}
        onOpenInNewWindow={initial ? () => void c.openInNewWindow(initial) : undefined}
        onDelete={initial ? () => c.requestDelete(initial) : undefined}
      />
      <EditorTabs tabs={panels} value={current.id} onChange={setTab} />
      {form.showReadOnlyNotice && <ProductionNotice />}
      {form.engine.comingSoon && (
        <p className="flex shrink-0 items-center gap-1.5 border-b border-border bg-warning/10 px-6 py-2 text-[12px] text-warning">
          <TriangleAlert size={13} className="shrink-0" />
          {form.engine.name} {txt.connectionEditor.isntAvailableInNodiDBYet}
        </p>
      )}
      <div className="min-h-0 flex-1 overflow-auto">
        <EditorSection key={current.id} id={current.id} title={current.title} description={current.description}>
          {current.content}
        </EditorSection>
      </div>
      <footer className="shrink-0 border-t border-border bg-sidebar px-6 py-3">
        <FormFooter
          test={form.test}
          saving={form.saving}
          connecting={connecting || (initial ? c.statusOf(initial.id) === 'connecting' : false)}
          dirty={form.dirty}
          isEditing={form.isEditing}
          onTest={() => void run(async () => form.runTest())}
          onSave={() => void save()}
          onConnect={() => void connect()}
        />
      </footer>
    </div>
  )
}

/** Pestañas según el motor: SSL y SSH solo aparecen si el motor los admite. */
function buildPanels(form: ConnectionFormApi, folders: string[]): Panel[] {
  const { engine: def, draft } = form
  const errorIn = errorSections(form)
  const file = def.transport === 'file'
  const sslOn = def.ssl && !def.ssl.offModes.includes(draft.ssl.mode)
  const panels: (Panel | false | undefined)[] = [
    { id: 'general', label: txt.connectionEditor.general, title: txt.connectionEditor.general, description: txt.connectionEditor.howThisConnectionAppearsIn, hasError: false, content: <GeneralBlock form={form} folders={folders} /> },
    {
      id: 'connection',
      label: file ? txt.connectionEditor.file : txt.connectionEditor.server,
      title: file ? txt.connectionEditor.file : txt.connectionEditor.server,
      description: file ? txt.connectionEditor.theDatabaseFileOnYour : txt.connectionEditor.whereTheDatabaseLives,
      hasError: false,
      content: (
        <>
          {def.url && <div className="mb-5"><UrlImport form={form} /></div>}
          <FieldGrid fields={form.fields.connection} form={form} />
        </>
      ),
    },
    { id: 'auth', label: txt.connectionEditor.authentication, title: txt.connectionEditor.authentication, description: txt.connectionEditor.howYouProveWhoYou, hasError: false, content: <AuthBlock form={form} /> },
    def.ssl && { id: 'ssl', label: 'SSL/TLS', badge: sslOn ? txt.connectionEditor.on : undefined, title: txt.connectionEditor.sslTlsEncryption, description: txt.connectionEditor.protectsTheDataTravelingBetween, hasError: false, content: <FieldGrid fields={form.fields.ssl} form={form} /> },
    def.ssh && { id: 'ssh', label: 'SSH', badge: draft.ssh.enabled ? txt.connectionEditor.on : undefined, title: txt.connectionEditor.sshTunnel, description: txt.connectionEditor.reachesTheDatabaseThroughAnother, hasError: false, content: <FieldGrid fields={form.fields.ssh} form={form} /> },
    { id: 'advanced', label: txt.connectionEditor.advanced, title: txt.connectionEditor.advanced, description: txt.connectionEditor.readOnlyModeTimeoutsAnd, hasError: false, content: <AdvancedBlock form={form} /> },
  ]
  return panels.filter((p): p is Panel => Boolean(p)).map((p) => ({ ...p, hasError: errorIn.has(p.id) }))
}

/** Pestañas que tienen algún error visible. */
function errorSections(form: ConnectionFormApi): Set<FormSection> {
  const out = new Set<FormSection>()
  for (const key of Object.keys(form.errors)) {
    if (key === 'name') out.add('general')
    else if (key === 'connectTimeoutSec' || key === 'queryTimeoutSec') out.add('advanced')
    else {
      for (const [section, fields] of Object.entries(form.fields) as [FormSection, { key: string }[]][]) {
        if (fields.some((f) => f.key === key)) out.add(section)
      }
    }
  }
  return out
}
