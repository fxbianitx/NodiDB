import { create } from 'zustand'
import type { Connection, ConnectionStatus } from '../types/connection.types'
import { onFoldersChanged, readFolders, saveFolders } from './foldersStorage'

interface ConnectionsState {
  connections: Connection[]
  loaded: boolean
  loading: boolean
  loadError: string | null
  extraFolders: string[]
  collapsed: string[]
  search: string
  creatingFolder: boolean
  statuses: Record<string, ConnectionStatus>
  errors: Record<string, string>

  setLoading: (loading: boolean) => void
  setLoadError: (error: string | null) => void
  setConnections: (list: Connection[]) => void
  upsert: (c: Connection) => void
  remove: (id: string) => void
  setStatus: (id: string, status: ConnectionStatus, error?: string) => void
  setSearch: (q: string) => void
  setCreatingFolder: (creating: boolean) => void
  addFolder: (name: string) => void
  /** Quita una carpeta creada a mano; si tiene conexiones, se sigue viendo por ellas. */
  removeFolder: (name: string) => void
  toggleFolder: (name: string) => void
  collapseAll: (folders: string[]) => void
  expandAll: () => void
}

export const useConnectionsStore = create<ConnectionsState>((set) => ({
  connections: [],
  loaded: false,
  loading: false,
  loadError: null,
  extraFolders: readFolders(),
  collapsed: [],
  search: '',
  creatingFolder: false,
  statuses: {},
  errors: {},

  setLoading: (loading) => set((s) => ({ loading, loadError: loading ? null : s.loadError })),
  setLoadError: (loadError) => set({ loadError, loading: false }),
  setConnections: (connections) => set({ connections, loaded: true, loading: false }),
  upsert: (c) =>
    set((s) => ({
      connections: s.connections.some((x) => x.id === c.id)
        ? s.connections.map((x) => (x.id === c.id ? c : x))
        : [...s.connections, c],
    })),
  remove: (id) =>
    set((s) => {
      const { [id]: _status, ...statuses } = s.statuses
      const { [id]: _error, ...errors } = s.errors
      void _status
      void _error
      return { connections: s.connections.filter((c) => c.id !== id), statuses, errors }
    }),
  setStatus: (id, status, error) =>
    set((s) => {
      const { [id]: _drop, ...errors } = s.errors
      void _drop
      return {
        statuses: { ...s.statuses, [id]: status },
        errors: status === 'error' && error ? { ...errors, [id]: error } : errors,
      }
    }),
  setSearch: (search) => set({ search }),
  setCreatingFolder: (creatingFolder) => set({ creatingFolder }),
  addFolder: (name) =>
    set((s) => {
      if (s.extraFolders.includes(name)) return s
      const extraFolders = [...s.extraFolders, name]
      saveFolders(extraFolders)
      return { extraFolders }
    }),
  removeFolder: (name) =>
    set((s) => {
      const extraFolders = s.extraFolders.filter((f) => f !== name)
      saveFolders(extraFolders)
      return { extraFolders }
    }),
  toggleFolder: (name) =>
    set((s) => ({
      collapsed: s.collapsed.includes(name) ? s.collapsed.filter((f) => f !== name) : [...s.collapsed, name],
    })),
  collapseAll: (folders) => set({ collapsed: folders }),
  expandAll: () => set({ collapsed: [] }),
}))

onFoldersChanged((extraFolders) => useConnectionsStore.setState({ extraFolders }))

/** API pública: conexión guardada por id (sin hooks; para comandos y utilidades). */
export const getConnectionById = (id: string) => useConnectionsStore.getState().connections.find((c) => c.id === id)
