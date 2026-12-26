/**
 * Registro de manejadores mock por nombre de comando (snake_case).
 * Cada módulo inscribe aquí los suyos desde su carpeta data/.
 */
export type MockHandler = (args?: object) => unknown | Promise<unknown>

export interface MockOptions {
  /** Rango de latencia simulada en ms; por defecto 200-600. */
  latency?: [min: number, max: number]
}

interface Entry {
  handler: MockHandler
  options: MockOptions
}

const entries = new Map<string, Entry>()

export function registerMock(command: string, handler: MockHandler, options: MockOptions = {}): void {
  entries.set(command, { handler, options })
}

export function getMock(command: string): MockHandler | undefined {
  return entries.get(command)?.handler
}

export function getMockLatency(command: string): [number, number] {
  return entries.get(command)?.options.latency ?? [200, 600]
}
