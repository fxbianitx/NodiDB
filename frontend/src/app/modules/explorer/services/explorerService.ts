import { invoke } from '@/app/api'
// Importar los mocks los inscribe en mockRegistry; el service es la única puerta a los datos.
import '../data/explorer.mock'
import type {
  ColumnInfo,
  DatabaseInfo,
  FunctionSummary,
  SchemaInfo,
  TableDetails,
  TableSummary,
} from '../types/explorer.types'

export const listDatabases = (connectionId: string) =>
  invoke<DatabaseInfo[]>('list_databases', { connectionId })

/** `engine` es una pista para el mock (esquema por defecto "dbo" en MSSQL); el backend real la ignorará. */
export const listSchemas = (connectionId: string, database: string, engine?: string) =>
  invoke<SchemaInfo[]>('list_schemas', { connectionId, database, engine })

export const listTables = (connectionId: string, database: string, schema: string) =>
  invoke<TableSummary[]>('list_tables', { connectionId, database, schema })

export const listColumns = (connectionId: string, database: string, schema: string, table: string) =>
  invoke<ColumnInfo[]>('list_columns', { connectionId, database, schema, table })

export const listFunctions = (connectionId: string, database: string, schema: string) =>
  invoke<FunctionSummary[]>('list_functions', { connectionId, database, schema })

export const getTableDetails = (connectionId: string, database: string, schema: string, table: string) =>
  invoke<TableDetails>('get_table_details', { connectionId, database, schema, table })

export const getTableDdl = (connectionId: string, database: string, schema: string, table: string) =>
  invoke<string>('get_table_ddl', { connectionId, database, schema, table })
