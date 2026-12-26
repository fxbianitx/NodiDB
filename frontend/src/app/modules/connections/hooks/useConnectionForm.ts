import { toastDbError } from '@/app/modules/db-messages'
import { useEffect, useMemo, useState } from 'react'
import { toast } from 'sonner'
import { useActiveConnection } from '@/app/context/connection/useActiveConnection'
import { parseConnectionUrl } from '../engines/connectionUrl'
import type { FieldDef, FieldKey } from '../engines/engine.types'
import { writeField } from '../engines/fieldValues'
import { getEngine } from '../engines/registry'
import { saveConnection } from '../services/connectionsService'
import { setLeaveGuard } from '../state/connectionHomeStore'
import { useConnectionsStore } from '../state/connectionsStore'
import type { Connection, ConnectionDraft, DbEngine, FieldValue } from '../types/connection.types'
import type { ErrorKey, FieldErrors, FormSection } from '../types/form.types'
import { toActiveConnection } from '../utils/connectionMapper'
import { changeAuthMethod, changeEngine, draftFromConnection, duplicateDraft, emptyDraft, rebaseDraft, sameValue } from '../utils/draft'
import { pickFile } from '../utils/pickFile'
import { needsReadOnlyNotice, sectionFields, validateDraft } from '../utils/validation'
import { useConnectionActions } from './useConnectionActions'
import { useConnectionTest } from './useConnectionTest'
import { common } from '@/app/i18n'
import { txt } from '../i18n'
import { useLocale } from '@/app/i18n'

interface Options {
  /** Conexión guardada que se edita. */
  initial?: Connection | null
  /** Conexión a duplicar (crea una nueva). */
  seed?: Connection | null
  engine?: DbEngine
  folder?: string
  /** Lo ya escrito antes de cambiar de motor. */
  carried?: ConnectionDraft
}

type TopLevel = 'name' | 'color' | 'environment' | 'folder' | 'readOnly' | 'connectTimeoutSec' | 'queryTimeoutSec' | 'saveSecrets'

/** Estado y acciones del editor de conexión. Todo lo que depende del motor sale del registro. */
export function useConnectionForm({ initial, seed, engine, folder, carried }: Options = {}) {
  /** Con qué se compara para saber si hay cambios: lo guardado (se renueva al guardar) o el formulario vacío. */
  const [start, setStart] = useState<ConnectionDraft>(() =>
    initial ? draftFromConnection(initial) : seed ? duplicateDraft(seed) : emptyDraft(engine, folder),
  )
  const [draft, setDraft] = useState(carried ?? start)
  const [touched, setTouched] = useState<ErrorKey[]>([])
  const [submitted, setSubmitted] = useState(false)
  const [saving, setSaving] = useState(false)
  const test = useConnectionTest()
  const { active, setActive } = useActiveConnection()
  const actions = useConnectionActions()

  const locale = useLocale() // los errores son texto
  const validation = useMemo(() => validateDraft(draft), [draft, locale]) // eslint-disable-line react-hooks/exhaustive-deps
  const errors: FieldErrors = useMemo(() => {
    const keys = Object.keys(validation.errors) as ErrorKey[]
    return Object.fromEntries(keys.filter((k) => submitted || touched.includes(k)).map((k) => [k, validation.errors[k]]))
  }, [validation, submitted, touched])
  const dirty = useMemo(() => !sameValue(start, draft), [start, draft])

  const [seen, setSeen] = useState(initial)
  if (initial && seen && initial !== seen) {
    const next = draftFromConnection(initial)
    setSeen(initial)
    setStart({ ...next, secrets: start.secrets })
    setDraft(rebaseDraft(draft, start, next))
  }

  const update = (fn: (d: ConnectionDraft) => ConnectionDraft) => {
    setDraft(fn)
    test.reset()
  }

  const setField = <K extends TopLevel>(key: K, value: ConnectionDraft[K]) => update((d) => ({ ...d, [key]: value }))
  const setValue = (key: FieldKey, value: FieldValue) => update((d) => writeField(d, key, value))
  const blur = (key: ErrorKey) => setTouched((t) => (t.includes(key) ? t : [...t, key]))

  const browse = async (f: FieldDef) => {
    const path = await pickFile(f.fileKind)
    if (path) setValue(f.key, path)
  }

  /** Rellena el formulario con una URL de conexión. Devuelve false si no se entiende. */
  const applyUrl = (text: string): boolean => {
    const patch = parseConnectionUrl(getEngine(draft.engine), text)
    if (!patch) return false
    update((d) => ({
      ...d,
      ...(patch.host !== undefined && { host: patch.host }),
      ...(patch.port !== undefined && { port: patch.port }),
      ...(patch.database !== undefined && { database: patch.database }),
      ...(patch.user !== undefined && { user: patch.user }),
      secrets: { ...d.secrets, ...patch.secrets },
      ssl: patch.sslMode ? { ...d.ssl, mode: patch.sslMode } : d.ssl,
      name: d.name || patch.database || patch.host || d.name,
    }))
    return true
  }

  // Con cambios sin guardar, irse a otra conexión pregunta antes. `id`: esta misma, que no es irse.
  useEffect(() => {
    setLeaveGuard(dirty ? { name: draft.name, id: initial?.id } : null)
  }, [dirty, draft.name, initial?.id])
  useEffect(() => () => setLeaveGuard(null), [])

  /** Valida; si falla devuelve la primera sección con errores (para llevar al usuario allí). */
  const check = (): FormSection | null => {
    setSubmitted(true)
    const first = Object.keys(validation.errors)[0] as ErrorKey | undefined
    return first ? (validation.sections[first] ?? 'general') : null
  }

  const save = async (): Promise<Connection | null> => {
    if (check()) return null
    setSaving(true)
    try {
      const saved = await saveConnection(draft)
      useConnectionsStore.getState().upsert(saved)
      setStart(draft)
      if (active?.id === saved.id) setActive(toActiveConnection(saved))
      toast.success(txt.useConnectionForm.connectionSaved)
      return saved
    } catch (e) {
      toastDbError(e, common.saveFailed)
      return null
    } finally {
      setSaving(false)
    }
  }

  /** Conecta; si hay cambios sin guardar, primero los guarda. */
  const connect = async (): Promise<boolean> => {
    // Las contraseñas escritas en el formulario sirven para esta conexión aunque no se guarden.
    const typed = Object.fromEntries(Object.entries(draft.secrets).filter(([, v]) => v))
    if (initial && !dirty) return actions.connect(initial, typed)
    const saved = await save()
    return saved ? actions.connect(saved, typed) : false
  }

  return {
    draft, errors, saving, dirty,
    engine: getEngine(draft.engine),
    fields: sectionFields(draft),
    isEditing: Boolean(initial),
    showReadOnlyNotice: needsReadOnlyNotice(draft),
    test: test.state,
    runTest: () => {
      if (!check()) void test.run(draft)
    },
    firstErrorSection: () => check(),
    setField, setValue, blur, browse, applyUrl, save, connect,
    setEngine: (id: DbEngine) => update((d) => changeEngine(d, id)),
    setAuthMethod: (id: string) => update((d) => changeAuthMethod(d, id)),
  }
}

export type ConnectionFormApi = ReturnType<typeof useConnectionForm>
