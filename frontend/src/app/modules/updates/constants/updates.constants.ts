/** Espera tras abrir la app antes de buscar (no compite con la carga de la conexión). */
export const AUTO_CHECK_DELAY_MS = 8_000
/** Con la app abierta mucho tiempo, vuelve a buscar cada 6 horas. */
export const AUTO_CHECK_EVERY_MS = 6 * 60 * 60 * 1000
export const UPDATE_TOAST_ID = 'nodidb-update'
/** Aviso de por qué no se puede actualizar ahora: uno solo, aunque se pulse varias veces. */
export const BLOCKED_TOAST_ID = 'nodidb-update-blocked'
