import { registerMock } from '@/app/api/mockRegistry'
import { SAVED_STORAGE_KEY } from '../constants/saved.constants'
import type { SavedQuery, SavedQueryDraft, SavedQueryPatch } from '../types/saved-query.types'

const ago = (days: number) => new Date(Date.now() - days * 86_400_000).toISOString()

const seed = (id: string, name: string, folder: string, sql: string, description: string, days: number, connectionId?: string): SavedQuery => ({
  id, name, description, sql, folder, connectionId, createdAt: ago(days + 5), updatedAt: ago(days),
})

/** Ejemplos iniciales (tablas ficticias): no se importan a la base local si siguen sin tocar. */
export const SEEDS: SavedQuery[] = [
  seed('sq1', 'Ventas diarias', 'Reportes', 'SELECT * FROM reporting.v_sales_daily ORDER BY day DESC LIMIT 30;', 'Últimos 30 días de ventas', 2, 'c5'),
  seed('sq2', 'Top productos', 'Reportes', 'SELECT * FROM reporting.v_top_products LIMIT 20;', 'Los 20 productos más vendidos', 4),
  seed('sq3', 'Ingresos por mes', 'Reportes', 'SELECT month, revenue, avg_ticket\n  FROM reporting.mv_monthly_revenue\n ORDER BY month DESC;', 'Vista materializada mensual', 9),
  seed('sq4', 'Pedidos de un cliente', 'Soporte', 'SELECT o.id, o.status, o.total, o.placed_at\n  FROM public.orders o\n WHERE o.customer_id = 1042\n ORDER BY o.placed_at DESC;', 'Cambia el customer_id', 1, 'c5'),
  seed('sq5', 'Pagos pendientes', 'Soporte', "SELECT p.id, p.order_id, p.amount, p.status\n  FROM public.payments p\n WHERE p.status = 'pending'\n LIMIT 100;", 'Pagos sin capturar', 3),
  seed('sq6', 'Envíos sin entregar', 'Soporte', 'SELECT * FROM public.shipments WHERE delivered_at IS NULL LIMIT 100;', 'Para atención al cliente', 6),
]

/** "Backend" local: persiste en localStorage con el contrato que tendrá el backend real. */
function read(): SavedQuery[] {
  try {
    const raw = localStorage.getItem(SAVED_STORAGE_KEY)
    if (raw) return JSON.parse(raw) as SavedQuery[]
  } catch {
    /* se usan las de ejemplo */
  }
  localStorage.setItem(SAVED_STORAGE_KEY, JSON.stringify(SEEDS))
  return SEEDS
}
const write = (list: SavedQuery[]) => localStorage.setItem(SAVED_STORAGE_KEY, JSON.stringify(list))
const FAST: [number, number] = [10, 60]

registerMock('list_saved_queries', () => read(), { latency: FAST })

registerMock('save_saved_query', (args) => {
  const { id, data } = args as { id?: string; data: SavedQueryPatch }
  const all = read()
  const now = new Date().toISOString()
  const prev = id ? all.find((q) => q.id === id) : undefined
  if (id && !prev) throw new Error('La consulta guardada no existe.')
  const { expectedSql, ...fields } = data
  if (prev && expectedSql !== undefined && expectedSql !== prev.sql) throw new Error('La consulta guardada cambió en otra ventana.')
  const saved: SavedQuery = prev
    ? { ...prev, ...fields, updatedAt: now }
    : { id: `sq-${Date.now()}`, createdAt: now, updatedAt: now, ...(fields as SavedQueryDraft) }
  write(prev ? all.map((q) => (q.id === saved.id ? saved : q)) : [...all, saved])
  return saved
}, { latency: FAST })

registerMock('delete_saved_query', (args) => {
  write(read().filter((q) => q.id !== (args as { id: string }).id))
  return null
}, { latency: FAST })
