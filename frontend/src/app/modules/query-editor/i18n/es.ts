import { plural } from '@/app/i18n/plural'

export const es = {
  completion: {
    table: 'tabla',
    view: 'vista',
    schema: 'esquema',
  },
  queryCommands: {
    runQuery: 'Ejecutar consulta',
    runCurrentStatement: 'Ejecutar sentencia actual',
    explainExecutionPlan: 'Explicar plan de ejecución',
    formatSql: 'Formatear SQL',
    saveQuery: 'Guardar consulta',
  },
  queryEditor: {
    couldntFormat: 'No se pudo formatear el SQL: está incompleto o tiene un error',
    couldntFormatAt: (line: string, column: string) => `No se pudo formatear el SQL: revisa la línea ${line}, columna ${column}`,
    queryUpdated: 'Consulta actualizada',
  },
  saveConflictDialog: {
    title: 'La consulta cambió en otra ventana',
    description: 'Se guardó con otro SQL después de abrirla aquí. Si la reemplazas, se pierde lo que se guardó allí.',
    replace: 'Reemplazar',
    saveAsNew: 'Guardar como nueva',
  },
  queryToolbar: {
    rowLimit: 'Límite de filas',
    format: 'Formatear',
  },
  readOnlyDialog: {
    connectionInReadOnlyMode: 'Conexión en modo solo lectura',
    thisConnectionDoesntAllowWrite: 'Esta conexión no permite sentencias de escritura. La consulta no se ha ejecutado.',
    gotIt: 'Entendido',
    blockedStatement: 'Sentencia bloqueada (',
  },
  riskGuard: {
    theTable: 'la tabla',
    truncateEmpties: (name: string) => `TRUNCATE: vacía ${name}`,
    alterTableDropRemovesA: 'ALTER TABLE … DROP: elimina una columna o restricción',
    changesDataOrStructure: (toUpperCase: string) => `${toUpperCase}: modifica datos o estructura`,
    deleteWithoutWhere: (name: string) => `DELETE sin WHERE: borra todas las filas de ${name}`,
    updateWithoutWhere: (name: string) => `UPDATE sin WHERE: cambia todas las filas de ${name}`,
    drops: (kind: string, name: string) => `DROP ${kind}: elimina ${name}`,
  },
  rowsLabel: {
    rows: (n: string) => `~${plural(n, 'fila', 'filas')}`,
  },
  runActions: {
    queryCanceled: 'Consulta cancelada',
    couldntLoadMoreRows: 'No se pudieron cargar más filas',
  },
  runConfirmDialog: {
    confirmBulkChange: 'Confirmar cambio masivo',
    writeToProduction: 'Escribir en producción',
    heavyQuery: 'Consulta pesada',
    thisConnection: 'esta conexión',
    thePlanEstimatesItWill: (scannedRows: string, name: string) => `El plan estima que recorrerá ${plural(scannedRows, 'fila', 'filas')} sin índice en "${name}".`,
    youreAboutToChangeData: (name: string) => `Vas a modificar datos en "${name}".`,
    runAnyway: 'Ejecutar igualmente',
    run: 'Ejecutar',
    aFilterOnAnIndexed: 'Un filtro sobre una columna con índice o un LIMIT la harán más ligera.',
    fullScanRows: (n: string) => `recorrido completo · ${plural(n, 'fila', 'filas')}`,
  },
  runControls: {
    runAll: 'Ejecutar todo',
    runSelection: 'Ejecutar selección',
    runCurrentStatement: 'Ejecutar sentencia actual',
    explainPlan: 'Explicar plan',
    run: 'Ejecutar',
    moreRunOptions: 'Más opciones de ejecución',
    runningFor: (elapsed: string) => `Ejecutando… ${elapsed}`,
  },
  useRunQuery: {
    theresNoSqlToRun: 'No hay SQL para ejecutar',
    selectAConnection: 'Selecciona una conexión',
  },
}
