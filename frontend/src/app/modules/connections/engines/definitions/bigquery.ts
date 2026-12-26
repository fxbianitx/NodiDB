import type { EngineDefinition } from '../engine.types'
import { txt } from '../../i18n'

export const bigquery = (): EngineDefinition => ({
  id: 'bigquery',
  comingSoon: true,
  name: 'BigQuery',
  badge: 'BQ',
  color: '#3B78E7',
  category: 'cloud',
  description: txt.bigquery.googleCloudsDataWarehouse,
  dialect: 'bigquery',
  transport: 'network',
  connectionFields: [
    { key: 'opt.projectId', label: txt.bigquery.projectProjectId, kind: 'text', required: true, placeholder: txt.bigquery.myProject123, span: 6 },
    { key: 'database', label: txt.bigquery.defaultDataset, kind: 'text', placeholder: txt.bigquery.optional, span: 3 },
    { key: 'opt.location', label: txt.bigquery.location, kind: 'text', placeholder: 'US, EU, europe-west1…', span: 3 },
  ],
  auth: [
    {
      id: 'service-account', label: txt.bigquery.serviceAccountJson, description: txt.bigquery.jsonKeyFileForA,
      fields: [{ key: 'auth.keyFile', label: txt.bigquery.keyFile, kind: 'file', fileKind: 'credentials', required: true, placeholder: txt.bigquery.keysProjectJson, span: 6 }],
    },
    { id: 'adc', label: txt.bigquery.gcloudCredentials, description: txt.bigquery.usesYourGcloudSessionGcloud, fields: [] },
    { id: 'oauth', label: txt.bigquery.googleAccountBrowser, description: txt.bigquery.signInWithYourGoogle, fields: [] },
  ],
  ssh: false,
  address: (c) => [c.params['opt.projectId'], c.database].filter(Boolean).join('.'),
  defaultSchema: (c) => c.database,
})
