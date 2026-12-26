export const dbId = (db: string) => `db:${db}`
export const schemaId = (db: string, schema: string) => `schema:${db}.${schema}`
export const folderId = (db: string, schema: string, kind: string) => `folder:${db}.${schema}.${kind}`
export const itemId = (type: string, db: string, schema: string, name: string) => `${type}:${db}.${schema}.${name}`
export const columnId = (parentId: string, column: string) => `column:${parentId}#${column}`
