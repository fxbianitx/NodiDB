import { invoke } from './dataClient'
import { registerMock } from './mockRegistry'

registerMock('set_unsaved_changes', () => null, { latency: [0, 0] })
registerMock('has_unsaved_changes', () => false, { latency: [0, 0] })
registerMock('has_running_queries', () => false, { latency: [0, 0] })

/** Dice al backend si esta ventana tiene filas sin guardar (macOS: «Salir» no cierra las ventanas y no preguntaba). */
export const setUnsavedChanges = (unsaved: boolean) => invoke<null>('set_unsaved_changes', { unsaved })

/** ¿Alguna ventana, esta u otra, tiene filas sin guardar? */
export const hasUnsavedChanges = () => invoke<boolean>('has_unsaved_changes')

/** ¿Hay consultas o exportaciones en marcha en alguna ventana? */
export const hasRunningQueries = () => invoke<boolean>('has_running_queries')
