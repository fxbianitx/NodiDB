import { plural } from '@/app/i18n/plural'
import type { es } from './es'

export const en: typeof es = {
  completion: {
    table: 'table',
    view: 'view',
    schema: 'schema',
  },
  queryCommands: {
    runQuery: 'Run query',
    runCurrentStatement: 'Run current statement',
    explainExecutionPlan: 'Explain execution plan',
    formatSql: 'Format SQL',
    saveQuery: 'Save query',
  },
  queryEditor: {
    couldntFormat: 'Couldn’t format the SQL: it’s incomplete or has an error',
    couldntFormatAt: (line, column) => `Couldn’t format the SQL: check line ${line}, column ${column}`,
    queryUpdated: 'Query updated',
  },
  saveConflictDialog: {
    title: 'The query changed in another window',
    description: 'It was saved with different SQL after you opened it here. If you replace it, what was saved there is lost.',
    replace: 'Replace',
    saveAsNew: 'Save as new',
  },
  queryToolbar: {
    rowLimit: 'Row limit',
    format: 'Format',
  },
  readOnlyDialog: {
    connectionInReadOnlyMode: 'Connection in read-only mode',
    thisConnectionDoesntAllowWrite: 'This connection doesn’t allow write statements. The query wasn’t run.',
    gotIt: 'Got it',
    blockedStatement: 'Blocked statement (',
  },
  riskGuard: {
    theTable: 'the table',
    truncateEmpties: (name) => `TRUNCATE: empties ${name}`,
    alterTableDropRemovesA: 'ALTER TABLE … DROP: removes a column or constraint',
    changesDataOrStructure: (toUpperCase) => `${toUpperCase}: changes data or structure`,
    deleteWithoutWhere: (name) => `DELETE without WHERE: deletes every row in ${name}`,
    updateWithoutWhere: (name) => `UPDATE without WHERE: changes every row in ${name}`,
    drops: (kind, name) => `DROP ${kind}: removes ${name}`,
  },
  rowsLabel: {
    rows: (n) => `~${plural(n, 'row', 'rows')}`,
  },
  runActions: {
    queryCanceled: 'Query canceled',
    couldntLoadMoreRows: 'Couldn’t load more rows',
  },
  runConfirmDialog: {
    confirmBulkChange: 'Confirm bulk change',
    writeToProduction: 'Write to production',
    heavyQuery: 'Heavy query',
    thisConnection: 'this connection',
    thePlanEstimatesItWill: (scannedRows, name) => `The plan estimates it will scan ${plural(scannedRows, 'row', 'rows')} without an index in “${name}”.`,
    youreAboutToChangeData: (name) => `You’re about to change data in “${name}”.`,
    runAnyway: 'Run anyway',
    run: 'Run',
    aFilterOnAnIndexed: 'A filter on an indexed column or a LIMIT will make it lighter.',
    fullScanRows: (n) => `full scan · ${plural(n, 'row', 'rows')}`,
  },
  runControls: {
    runAll: 'Run all',
    runSelection: 'Run selection',
    runCurrentStatement: 'Run current statement',
    explainPlan: 'Explain plan',
    run: 'Run',
    moreRunOptions: 'More run options',
    runningFor: (elapsed) => `Running… ${elapsed}`,
  },
  useRunQuery: {
    theresNoSqlToRun: 'There’s no SQL to run',
    selectAConnection: 'Select a connection',
  },
}
