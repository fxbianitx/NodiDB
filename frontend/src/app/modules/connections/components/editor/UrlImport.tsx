import { Link2 } from 'lucide-react'
import { useState } from 'react'
import { Button, Input } from '@/app/components/ui'
import type { ConnectionFormApi } from '../../hooks/useConnectionForm'
import { common } from '@/app/i18n'
import { txt } from '../../i18n'

/** Pegar una URL de conexión para rellenar el formulario de una vez. */
export default function UrlImport({ form }: { form: ConnectionFormApi }) {
  const [open, setOpen] = useState(false)
  const [text, setText] = useState('')
  const [error, setError] = useState(false)
  const url = form.engine.url
  if (!url) return null

  if (!open) {
    return (
      <button type="button" onClick={() => setOpen(true)} className="flex cursor-pointer items-center gap-1.5 rounded text-[12px] text-accent-text outline-none hover:underline focus-visible:ring-1 focus-visible:ring-accent">
        <Link2 size={13} />{txt.urlImport.haveAConnectionUrlPaste}
      </button>
    )
  }
  const apply = () => {
    const ok = form.applyUrl(text)
    setError(!ok)
    if (ok) {
      setText('')
      setOpen(false)
    }
  }
  return (
    <div className="rounded-md border border-border bg-panel p-2.5">
      <div className="flex gap-1.5">
        <Input autoFocus mono aria-label={txt.urlImport.connectionUrl} placeholder={url.example} value={text} invalid={error} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && apply()} />
        <Button variant="primary" onClick={apply} disabled={!text.trim()}>{txt.urlImport.apply}</Button>
        <Button variant="ghost" onClick={() => setOpen(false)}>{common.cancel}</Button>
      </div>
      <p className={error ? 'mt-1.5 text-[11px] text-error' : 'mt-1.5 text-[11px] text-faint'}>
        {error ? txt.urlImport.urlNotRecognizedItMust(url.schemes.map((s) => `${s}://`).join(txt.urlImport.or)) : txt.urlImport.fillsInTheServerPort}
      </p>
    </div>
  )
}
