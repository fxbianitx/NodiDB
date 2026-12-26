/** Aviso entre ventanas: una guardó, movió o borró una consulta guardada y las demás recargan su lista. */
const channel = typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel('nodidb-saved-queries') : null

export const notifySavedQueriesChanged = (): void => channel?.postMessage('changed')

export const onSavedQueriesChangedElsewhere = (listener: () => void): void => channel?.addEventListener('message', listener)
