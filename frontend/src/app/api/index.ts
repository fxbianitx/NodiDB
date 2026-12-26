import { registerMock } from './mockRegistry'

export { invoke, isDesktopApp, CommandError } from './dataClient'
export { backendLanguageReady, syncBackendLanguage } from './backendLanguage'
export { NATIVE_COMMANDS } from './nativeCommands'
export type { DbMessage, DbSeverity } from './dbMessage'
export { registerMock } from './mockRegistry'
export { hasRunningQueries, hasUnsavedChanges, setUnsavedChanges } from './unsavedChanges'

export interface PingResponse {
  message: string
  timestamp: string
}

// Comando de ejemplo para comprobar el cableado de dataClient + mockRegistry.
registerMock('ping', (): PingResponse => ({ message: 'pong', timestamp: new Date().toISOString() }))

export interface AppInfo {
  name: string
  version: string
  os: string
  arch: string
}

// En el navegador no hay backend: se simula. En escritorio lo contesta Rust.
registerMock('app_info', (): AppInfo => ({ name: 'NodiDB', version: 'navegador (mock)', os: navigator.platform, arch: '' }))
