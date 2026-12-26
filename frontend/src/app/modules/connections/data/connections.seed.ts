import type { Connection } from '../types/connection.types'

const ago = (hours: number) => new Date(Date.now() - hours * 3_600_000).toISOString()
const noSsh = { enabled: false, host: '', port: 22, user: '', authMethod: 'key' as const, keyPath: '' }
const ssl = (mode: string) => ({ mode, caPath: '', certPath: '', keyPath: '', rejectUnauthorized: true })

const base = {
  filePath: '', readOnly: true, connectTimeoutSec: 15, queryTimeoutSec: 0, authMethod: 'password',
  params: {}, savedSecrets: ['password'], ssh: noSsh, database: '', user: '', host: '', port: 0,
}

/** Conexiones de ejemplo del mock. Sin contraseñas: solo los nombres en `savedSecrets`. */
export const SEED_CONNECTIONS: Connection[] = [
  { ...base, id: 'c1', name: 'Tienda — Producción', engine: 'postgres', color: 'red', environment: 'production', folder: 'Producción', host: 'db-prod-01.tienda.example.com', port: 5432, database: 'tienda_prod', user: 'readonly_app', ssl: ssl('verify-full'), ssh: { enabled: true, host: 'bastion.tienda.example.com', port: 22, user: 'deploy', authMethod: 'key', keyPath: '~/.ssh/id_ed25519' }, createdAt: ago(24 * 200), lastUsedAt: ago(2) },
  { ...base, id: 'c2', name: 'Facturación — Producción', engine: 'mssql', color: 'red', environment: 'production', folder: 'Producción', host: 'sql-fact-prod.corp.local', port: 1433, database: 'Facturacion', user: 'svc_readonly', authMethod: 'ntlm', params: { 'auth.domain': 'CORP', 'opt.encrypt': 'mandatory', 'opt.trustServerCertificate': false }, ssl: ssl(''), createdAt: ago(24 * 150), lastUsedAt: ago(26) },
  { ...base, id: 'c3', name: 'Analytics', engine: 'mysql', color: 'orange', environment: 'staging', folder: 'Producción', host: 'analytics-replica.eu-west-1.rds.amazonaws.com', port: 3306, database: 'analytics', user: 'analyst_ro', authMethod: 'aws-iam', params: { 'auth.region': 'eu-west-1', 'auth.credentials': 'profile', 'auth.profile': 'default' }, savedSecrets: [], ssl: ssl('required'), createdAt: ago(24 * 90), lastUsedAt: ago(24 * 4) },
  { ...base, id: 'c4', name: 'Tienda — Staging', engine: 'postgres', color: 'yellow', folder: 'Staging', host: 'db-staging.tienda.example.com', port: 5432, database: 'tienda_staging', user: 'staging_ro', ssl: ssl('require'), createdAt: ago(24 * 120), lastUsedAt: ago(5) },
  { ...base, id: 'c5', name: 'Postgres local', engine: 'postgres', color: 'green', folder: 'Local', host: 'localhost', port: 5432, database: 'postgres', user: 'postgres', ssl: ssl('disable'), createdAt: ago(24 * 60), lastUsedAt: ago(0.3) },
  { ...base, id: 'c6', name: 'MySQL Docker', engine: 'mysql', color: 'blue', folder: 'Local', host: '127.0.0.1', port: 3306, database: 'sakila', user: 'root', savedSecrets: [], ssl: ssl('disabled'), createdAt: ago(24 * 45), lastUsedAt: ago(24 * 9) },
  { ...base, id: 'c7', name: 'Pruebas SQLite', engine: 'sqlite', color: 'gray', folder: 'Local', authMethod: 'none', savedSecrets: [], filePath: '~/data/pruebas.db', ssl: ssl(''), createdAt: ago(24 * 30), lastUsedAt: ago(24 * 15) },
  { ...base, id: 'c8', name: 'ERP Oracle', engine: 'oracle', color: 'purple', folder: 'Staging', host: 'oracle-erp.corp.local', port: 1521, database: 'ERPPDB', user: 'ERP_RO', params: { 'opt.connectBy': 'service', 'auth.role': 'default' }, ssl: ssl(''), createdAt: ago(24 * 20), lastUsedAt: ago(24 * 3) },
]
