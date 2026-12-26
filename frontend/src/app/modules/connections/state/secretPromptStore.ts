import { create } from 'zustand'
import type { FieldDef } from '../engines/engine.types'
import type { Connection } from '../types/connection.types'

export interface SecretAnswer {
  secrets: Record<string, string>
  remember: boolean
}

interface PromptRequest {
  connection: Connection
  fields: FieldDef[]
  resolve: (answer: SecretAnswer | null) => void
}

interface PromptState {
  request: PromptRequest | null
  set: (request: PromptRequest | null) => void
}

export const useSecretPromptStore = create<PromptState>((set) => ({
  request: null,
  set: (request) => set({ request }),
}))

/** Pide al usuario los secretos que no están guardados. Devuelve null si cancela. */
export function askSecrets(connection: Connection, fields: FieldDef[]): Promise<SecretAnswer | null> {
  return new Promise((resolve) => useSecretPromptStore.getState().set({ connection, fields, resolve }))
}
