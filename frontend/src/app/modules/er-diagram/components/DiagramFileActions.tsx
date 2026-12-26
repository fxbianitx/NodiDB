import { Check, Download, Save, TriangleAlert } from 'lucide-react'
import { useState } from 'react'
import { toast } from 'sonner'
import { useActiveConnectionStore } from '@/app/context/connection/activeConnectionStore'
import { Button, DropdownMenu, type MenuEntry } from '@/app/components/ui'
import { download, fileSafe } from '../utils/download'
import { diagramImage, type ImageBackground, type ImageFormat } from '../utils/exportImage'
import { exportText, TEXT_FORMATS, type TextFormat } from '../utils/exportText'
import type { SchemaGraph } from '../types/er.types'
import type { Node } from '@xyflow/react'
import SaveDiagramDialog from './SaveDiagramDialog'
import { common } from '@/app/i18n'
import { txt } from '../i18n'

interface Props {
  /** Nombre del diagrama guardado (si no, es el diagrama del esquema y se ofrece "Guardar"). */
  savedName?: string
  defaultName: string
  /** Tablas y relaciones que incluye el diagrama (para los formatos de texto). */
  graph: SchemaGraph
  missing: string[]
  getCanvas: () => HTMLElement | null
  getNodes: () => Node[]
  onSaveAs: (name: string) => Promise<unknown>
  /** Quita el resaltado del ratón antes de capturar la imagen (si no, sale con tablas atenuadas). */
  clearHighlight: () => void
}

/** Guardar el diagrama con nombre y exportarlo (imagen o texto). */
export default function DiagramFileActions({ savedName, defaultName, graph, missing, getCanvas, getNodes, onSaveAs, clearHighlight }: Props) {
  const [saving, setSaving] = useState(false)
  const name = fileSafe(savedName ?? defaultName)

  const image = async (format: ImageFormat, background: ImageBackground) => {
    const canvas = getCanvas()
    if (!canvas) return
    clearHighlight()
    // Dos fotogramas: que React pinte el lienzo sin resaltado antes de copiarlo.
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))
    const id = toast.loading(txt.diagramFileActions.generatingImage)
    try {
      const progress = (done: number) => toast.loading(txt.diagramFileActions.generatingImage2(Math.round(done * 100)), { id })
      const { blob, scale } = await diagramImage(canvas, getNodes(), format, background, progress)
      download(`${name}.${format}`, blob)
      // Un diagrama enorme no cabe en un PNG a tamaño real: se avisa para que use SVG si lo quiere nítido.
      if (scale < 1) toast.success(txt.diagramFileActions.imageExportedAtAReduced, { id, description: txt.diagramFileActions.exportedAtBecauseTheDiagram(Math.round(scale * 100)) })
      else toast.success(txt.diagramFileActions.imageExported, { id })
    } catch (e) {
      toast.error(txt.diagramFileActions.couldntExportTheImage, { id, description: e instanceof Error ? e.message : undefined })
    }
  }
  const text = (format: TextFormat, copy: boolean) => {
    const content = exportText(format, graph, useActiveConnectionStore.getState().active?.engine)
    if (!copy) return download(`${name}.${TEXT_FORMATS[format].ext}`, content, TEXT_FORMATS[format].mime)
    navigator.clipboard.writeText(content).then(
      () => toast.success(txt.diagramFileActions.formatCopied(TEXT_FORMATS[format].label)),
      () => toast.error(common.copyFailed),
    )
  }

  const formats = Object.keys(TEXT_FORMATS) as TextFormat[]
  const items: MenuEntry[] = [
    { id: 'png', label: txt.diagramFileActions.pngImage, onSelect: () => void image('png', 'theme') },
    { id: 'png-t', label: txt.diagramFileActions.pngImageTransparentBackground, onSelect: () => void image('png', 'transparent') },
    { id: 'svg', label: txt.diagramFileActions.svgImage, onSelect: () => void image('svg', 'theme') },
    { id: 's1', label: '', separator: true },
    ...formats.map((f) => ({ id: f, label: `${TEXT_FORMATS[f].label} (.${TEXT_FORMATS[f].ext})`, onSelect: () => text(f, false) })),
    { id: 's2', label: '', separator: true },
    ...formats.map((f) => ({ id: `copy-${f}`, label: txt.diagramFileActions.copyAs(TEXT_FORMATS[f].label), onSelect: () => text(f, true) })),
  ]

  return (
    <div className="flex shrink-0 items-center gap-1">
      {missing.length > 0 && (
        <span className="flex items-center gap-1 text-[length:var(--fs-ui-sm)] text-warning" title={txt.diagramFileActions.noLongerInTheDatabase(missing.join(', '))}>
          <TriangleAlert size={12} />{missing.length}<span className="hidden xl:inline">{txt.diagramFileActions.tablesNotFound(missing.length)}</span>
        </span>
      )}
      {savedName ? (
        <span className="flex items-center gap-1 whitespace-nowrap px-1 text-[length:var(--fs-ui-sm)] text-muted" title={txt.diagramFileActions.changesSaveAutomatically}>
          <Check size={12} className="text-success" /><span className="hidden xl:inline">{txt.diagramFileActions.saved}</span>
        </span>
      ) : (
        <Button size="sm" variant="ghost" className="whitespace-nowrap px-1.5" title={txt.diagramFileActions.saveDiagram} onClick={() => setSaving(true)}><Save size={12} /><span className="hidden xl:inline">{common.save}</span></Button>
      )}
      <DropdownMenu
        align="end"
        items={items}
        trigger={<Button size="sm" variant="ghost" className="whitespace-nowrap px-1.5" aria-label={txt.diagramFileActions.export} title={txt.diagramFileActions.export}><Download size={12} /><span className="hidden xl:inline">{txt.diagramFileActions.export}</span></Button>}
      />
      {saving && (
        <SaveDiagramDialog
          defaultName={defaultName}
          tableCount={graph.tables.length}
          onCancel={() => setSaving(false)}
          onSave={async (n) => {
            await onSaveAs(n)
            setSaving(false)
            toast.success(txt.diagramFileActions.diagramSaved, { description: txt.diagramFileActions.youllFindItInSaved })
          }}
        />
      )}
    </div>
  )
}
