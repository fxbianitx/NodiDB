/**
 * Monaco incluido en la app. Por defecto `@monaco-editor/react` lo descarga de jsDelivr (otra versión, y sin
 * internet el editor no carga): aquí se le pasa nuestro Monaco reducido (solo SQL) y su worker, empaquetados por
 * Vite. Basta con importar este módulo antes de montar un `<Editor>` (lo hacen SqlEditor y DdlEditor).
 *
 * Solo hace falta el worker base del editor: el SQL se colorea en el hilo principal y el autocompletado es
 * nuestro (useSqlCompletion).
 */
import { loader } from '@monaco-editor/react'
import EditorWorker from '@monaco/editor/editor.worker.js?worker'
import * as monaco from './monacoEditor'

window.MonacoEnvironment = { getWorker: () => new EditorWorker() }
loader.config({ monaco })
