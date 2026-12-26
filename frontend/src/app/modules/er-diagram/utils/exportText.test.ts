import { expect, it } from 'vitest'
import type { SchemaGraph } from '../types/er.types'
import { exportText } from './exportText'

const column = (name: string, over = {}) => ({ name, dataType: 'integer', nullable: false, isPrimaryKey: false, isForeignKey: false, ...over })
const table = (name: string, columns: ReturnType<typeof column>[]) => ({ id: `public.${name}`, schema: 'public', name, kind: 'table' as const, estimatedRows: 0, columns })
const graph: SchemaGraph = {
  tables: [table('Año fiscal', [column('N° año', { isPrimaryKey: true })]), table('user', [column('id', { isPrimaryKey: true }), column('año.id', { isForeignKey: true })])],
  relations: [{ id: 'r', constraintName: 'user año', fromTable: 'public.user', fromColumn: 'año.id', toTable: 'public.Año fiscal', toColumn: 'N° año', columns: [{ from: 'año.id', to: 'N° año' }], nullable: false, unique: false }],
}

it('SQL con las comillas del motor', () => {
  const pg = exportText('sql', graph, 'postgres')
  expect(pg).toContain('CREATE TABLE public."Año fiscal" (\n  "N° año" integer NOT NULL,\n  PRIMARY KEY ("N° año")\n);')
  expect(pg).toContain('ALTER TABLE public."user" ADD CONSTRAINT "user año" FOREIGN KEY ("año.id") REFERENCES public."Año fiscal" ("N° año");')
  expect(exportText('sql', graph, 'mysql')).toContain('CREATE TABLE public.`Año fiscal`')
})

it('Mermaid y DBML con nombres que se pueden leer', () => {
  const mermaid = exportText('mermaid', graph)
  expect(mermaid).toContain('  "Año fiscal" {\n    integer N_año PK')
  expect(mermaid).toContain('  "Año fiscal" ||--o{ user : "año.id"')
  const dbml = exportText('dbml', graph)
  expect(dbml).toContain('Table public."Año fiscal" {\n  "N° año" integer [pk]')
  expect(dbml).toContain('Ref "user año": public.user."año.id" > public."Año fiscal"."N° año"')
})

it('una clave foránea de dos columnas es una sola relación', () => {
  const g: SchemaGraph = {
    tables: [table('pedidos', [column('anio', { isPrimaryKey: true }), column('numero', { isPrimaryKey: true })]), table('lineas', [column('anio'), column('numero')])],
    relations: [{
      id: 'r', constraintName: 'fk_pedido', fromTable: 'public.lineas', fromColumn: 'anio', toTable: 'public.pedidos', toColumn: 'anio',
      columns: [{ from: 'anio', to: 'anio' }, { from: 'numero', to: 'numero' }], nullable: false, unique: false,
    }],
  }
  expect(exportText('sql', g, 'postgres')).toContain('ADD CONSTRAINT fk_pedido FOREIGN KEY (anio, numero) REFERENCES public.pedidos (anio, numero);')
  expect(exportText('dbml', g)).toContain('Ref fk_pedido: public.lineas.(anio, numero) > public.pedidos.(anio, numero)')
  expect(exportText('mermaid', g)).toContain('pedidos ||--o{ lineas : "anio, numero"')
})
