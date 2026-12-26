export const OPEN_COMMAND_PALETTE_EVENT = 'appname:open-command-palette'

/** La paleta de comandos (fase 7) escuchará este evento. */
export const emitOpenCommandPalette = (): void => {
  window.dispatchEvent(new CustomEvent(OPEN_COMMAND_PALETTE_EVENT))
}
