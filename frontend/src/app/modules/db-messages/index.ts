// API pública del módulo db-messages: errores, advertencias y avisos de las bases de datos, estandarizados.
export { default as DbMessageCard } from './components/DbMessageCard'
export { default as DbMessageItem } from './components/DbMessageItem'
export { default as DbErrorState } from './components/DbErrorState'
export { SEVERITY_STYLE } from './components/severity'
export { explain, SEVERITY_LABEL } from './utils/explain'
export { toDbMessage, isDbMessage } from './utils/toDbMessage'
export { toastDbError } from './utils/toastDbError'
