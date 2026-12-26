import type { TableSpec } from '../types/catalog.types'
import { col, createdAt, idCol } from './spec.helpers'

const MB = 1024 * 1024

export const OTHER_TABLES: TableSpec[] = [
  {
    schema: 'audit', name: 'login_events', kind: 'table', rows: 2_100_450, size: 298 * MB,
    comment: 'Registro de inicios de sesión',
    columns: [
      idCol('login_events'),
      col('user_id', 'integer', { fk: 'users.id' }),
      col('ip', 'inet'),
      col('user_agent', 'text', { null: true }),
      col('success', 'boolean'),
      createdAt(),
    ],
  },
  {
    schema: 'audit', name: 'change_log', kind: 'table', rows: 612_330, size: 187 * MB,
    comment: 'Cambios realizados sobre datos sensibles',
    columns: [
      idCol('change_log'),
      col('table_name', 'character varying(63)'),
      col('record_id', 'bigint'),
      col('action', 'character varying(10)'),
      col('changed_by', 'integer', { fk: 'users.id' }),
      col('diff', 'jsonb'),
      col('changed_at', 'timestamp with time zone', { def: 'now()' }),
    ],
  },
  {
    schema: 'reporting', name: 'v_sales_daily', kind: 'view', rows: 1_460, size: 0,
    comment: 'Ventas agregadas por día',
    definition:
      "SELECT date_trunc('day', o.placed_at)::date AS day,\n       count(*) AS orders_count,\n       sum(oi.quantity) AS items_sold,\n       sum(o.subtotal) AS gross_revenue,\n       sum(o.total) AS net_revenue\n  FROM public.orders o\n  JOIN public.order_items oi ON oi.order_id = o.id\n WHERE o.status <> 'cancelled'\n GROUP BY 1",
    columns: [
      col('day', 'date'),
      col('orders_count', 'bigint'),
      col('items_sold', 'bigint'),
      col('gross_revenue', 'numeric'),
      col('net_revenue', 'numeric'),
    ],
  },
  {
    schema: 'reporting', name: 'v_top_products', kind: 'view', rows: 500, size: 0,
    comment: 'Productos más vendidos',
    definition:
      'SELECT p.id AS product_id,\n       p.sku,\n       p.name,\n       sum(oi.quantity) AS units_sold,\n       sum(oi.quantity * oi.unit_price) AS revenue\n  FROM public.products p\n  JOIN public.product_variants v ON v.product_id = p.id\n  JOIN public.order_items oi ON oi.product_variant_id = v.id\n GROUP BY p.id, p.sku, p.name\n ORDER BY revenue DESC\n LIMIT 500',
    columns: [
      col('product_id', 'bigint'),
      col('sku', 'character varying(40)'),
      col('name', 'character varying(200)'),
      col('units_sold', 'bigint'),
      col('revenue', 'numeric'),
    ],
  },
  {
    schema: 'reporting', name: 'mv_monthly_revenue', kind: 'materialized_view', rows: 48, size: 96 * 1024,
    comment: 'Ingresos mensuales (se refresca cada noche)',
    definition:
      "SELECT date_trunc('month', placed_at)::date AS month,\n       count(*) AS orders,\n       sum(total) AS revenue,\n       avg(total) AS avg_ticket\n  FROM public.orders\n GROUP BY 1",
    columns: [
      col('month', 'date'),
      col('orders', 'bigint'),
      col('revenue', 'numeric'),
      col('avg_ticket', 'numeric'),
    ],
  },
]
