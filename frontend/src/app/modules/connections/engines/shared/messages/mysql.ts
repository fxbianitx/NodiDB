import type { ExplainedMessage, MessageExplainer } from '../../engine.types'
import type { DbMessage } from '@/app/api'
import { name } from './helpers'
import { txt } from '../../../i18n'

type Entry = (m: DbMessage) => ExplainedMessage

const quoteHint = () => txt.mysqlMessages.inMySQLTextGoesIn
const READONLY: Entry = () => ({
  title: txt.mysqlMessages.readOnlyConnection,
  explanation: txt.mysqlMessages.thisConnectionDoesntAllowChanging,
  suggestion: txt.mysqlMessages.turnOffReadOnlyIn,
})

/** Primer texto entre comillas simples del mensaje: «Unknown database 'x'» → x. */
const single = (text: string, index = 0): string | undefined => [...text.matchAll(/'([^']*)'/g)][index]?.[1]

// Números de error de MySQL/MariaDB (https://dev.mysql.com/doc/mysql-errors/8.4/en/server-error-reference.html).
const BY_CODE: Record<string, Entry> = {
  // Conexión y acceso
  '1045': () => ({ title: txt.mysqlMessages.wrongUsernameOrPassword, explanation: txt.mysqlMessages.theServerRejectedTheCredentials, suggestion: txt.mysqlMessages.checkTheUsernameAndPassword }),
  '1044': (m) => ({ title: txt.mysqlMessages.noAccessToTheDatabase, explanation: txt.mysqlMessages.theUserHasNoPermission(name(single(m.message, 1), txt.unnamed.thatDatabase)), suggestion: txt.mysqlMessages.askTheAdministratorForA }),
  '1049': (m) => ({ title: txt.mysqlMessages.theDatabaseDoesntExist, explanation: txt.mysqlMessages.theresNoDatabaseCalledOn(name(single(m.message), txt.unnamed.calledThat)), suggestion: txt.mysqlMessages.fixTheDatabaseNameIn }),
  '1040': () => ({ title: txt.mysqlMessages.tooManyConnections, explanation: txt.mysqlMessages.theServerReachedItsMaximum, suggestion: txt.mysqlMessages.closeConnectionsYoureNotUsing }),
  '1142': (m) => ({ title: txt.mysqlMessages.permissionDenied, explanation: txt.mysqlMessages.yourUserCantDoThat(name(m.table ?? single(m.message, 2), txt.unnamed.theTable)), suggestion: txt.mysqlMessages.askTheAdministratorForThe }),
  '1227': () => ({ title: txt.mysqlMessages.permissionDenied, explanation: txt.mysqlMessages.theOperationNeedsAPrivilege }),
  '2003': () => ({ title: txt.mysqlMessages.couldntConnect, explanation: txt.mysqlMessages.theresNoMySQLServerListening, suggestion: txt.mysqlMessages.checkTheHostThePort }),
  '2013': () => ({ title: txt.mysqlMessages.connectionLost, explanation: txt.mysqlMessages.theConnectionToTheServer, suggestion: txt.mysqlMessages.reconnectAndRunTheQuery }),

  // Objetos que no existen o ya existen
  '1146': (m) => ({ title: txt.mysqlMessages.theTableDoesntExist, explanation: txt.mysqlMessages.theresNoTableOrView(name(m.table, txt.unnamed.withThatName), m.schema ? txt.unnamed.inDatabase(name(m.schema, '')) : ''), suggestion: txt.mysqlMessages.checkTheNameAndThe }),
  '1051': (m) => ({ title: txt.mysqlMessages.theTableDoesntExist, explanation: txt.mysqlMessages.cantDropItDoesntExist(name(m.table, txt.unnamed.theTable)), suggestion: txt.mysqlMessages.useDropTableIfExists }),
  '1050': (m) => ({ title: txt.mysqlMessages.theTableAlreadyExists, explanation: txt.mysqlMessages.theresAlreadyATable(name(m.table, txt.unnamed.withThatName)), suggestion: txt.mysqlMessages.useAnotherNameOrCreate }),
  '1054': (m) => ({ title: txt.mysqlMessages.theColumnDoesntExist, explanation: txt.mysqlMessages.theColumnIsntInThe(name(m.column, txt.unnamed.inQuestion)), suggestion: txt.mysqlMessages.checkTheNameInThe(quoteHint()) }),
  '1052': (m) => ({ title: txt.mysqlMessages.ambiguousColumn, explanation: txt.mysqlMessages.theColumnExistsInMore(name(m.column, '')), suggestion: txt.mysqlMessages.prefixItWithTheTables }),
  '1305': (m) => ({ title: txt.mysqlMessages.theFunctionDoesntExist, explanation: txt.mysqlMessages.theresNoFunctionOrProcedure(name(single(m.message), '')), suggestion: txt.mysqlMessages.checkTheNameAndThe2 }),
  '1046': () => ({ title: txt.mysqlMessages.noDatabaseSelected, explanation: txt.mysqlMessages.theQueryUsesTablesWithout, suggestion: txt.mysqlMessages.pickADatabaseInThe }),

  // Sintaxis
  '1064': () => ({ title: txt.mysqlMessages.syntaxError, explanation: txt.mysqlMessages.mySQLDoesntUnderstandTheStatement, suggestion: txt.mysqlMessages.checkCommasParenthesesAndReserved(quoteHint()) }),
  '1055': () => ({ title: txt.mysqlMessages.missingGroupBy, explanation: txt.mysqlMessages.aColumnAppearsInThe, suggestion: txt.mysqlMessages.addItToGroupBy }),
  '1111': () => ({ title: txt.mysqlMessages.misusedAggregate, explanation: txt.mysqlMessages.anAggregateFunctionCountSum, suggestion: txt.mysqlMessages.moveItToHavingOr }),
  '1241': () => ({ title: txt.mysqlMessages.wrongNumberOfColumns, explanation: txt.mysqlMessages.aSubqueryOrComparisonReturns }),
  '1242': () => ({ title: txt.mysqlMessages.theSubqueryReturnsSeveralRows, explanation: txt.mysqlMessages.aSingleValueWasExpected, suggestion: txt.mysqlMessages.useInInsteadOfOr }),

  // Integridad
  '1062': (m) => ({ title: txt.mysqlMessages.duplicateValue, explanation: txt.mysqlMessages.theresAlreadyARowWith(name(m.table, txt.unnamed.theTable), name(m.constraint, txt.unnamed.uniqueConstraint)), suggestion: txt.mysqlMessages.useAnotherValueOrInsert }),
  '1452': (m) => ({ title: txt.mysqlMessages.invalidReferenceForeignKey, explanation: txt.mysqlMessages.pointsToARowThat(name(m.table, txt.unnamed.theTableStart), name(m.constraint, txt.unnamed.foreignKeyConstraint), m.column ? txt.unnamed.columnSuffix(name(m.column, '')) : ''), suggestion: txt.mysqlMessages.createTheReferencedRowFirst }),
  '1451': (m) => ({ title: txt.mysqlMessages.otherRowsDependOnThis, explanation: txt.mysqlMessages.itCantBeDeletedOr(name(m.table, txt.unnamed.anotherTable), name(m.constraint, txt.unnamed.foreignKeyConstraint)), suggestion: txt.mysqlMessages.deleteOrUpdateTheRows }),
  '1048': (m) => ({ title: txt.mysqlMessages.missingRequiredValue, explanation: txt.mysqlMessages.theColumnDoesntAllowNull(name(m.column, txt.unnamed.inQuestion)), suggestion: txt.mysqlMessages.giveTheColumnAValue }),
  '1364': (m) => ({ title: txt.mysqlMessages.missingRequiredValue, explanation: txt.mysqlMessages.theColumnHasNoDefault(name(single(m.message), txt.unnamed.inQuestion)), suggestion: txt.mysqlMessages.includeItInTheInsert }),
  '3819': (m) => ({ title: txt.mysqlMessages.checkConstraintViolated, explanation: txt.mysqlMessages.aValueBreaksTheTables(name(m.constraint, 'CHECK')) }),
  '1216': () => ({ title: txt.mysqlMessages.invalidReferenceForeignKey, explanation: txt.mysqlMessages.theRowPointsToOne }),
  '1217': () => ({ title: txt.mysqlMessages.otherRowsDependOnThis, explanation: txt.mysqlMessages.otherRowsReferenceItThrough }),

  // Datos
  '1406': (m) => ({ title: txt.mysqlMessages.textTooLong, explanation: txt.mysqlMessages.theValueDoesntFitIn(name(m.column, txt.unnamed.inQuestion)), suggestion: txt.mysqlMessages.shortenItOrMakeThe }),
  '1264': (m) => ({ title: txt.mysqlMessages.numberOutOfRange, explanation: txt.mysqlMessages.theValueDoesntFitIn2(name(m.column, txt.unnamed.inQuestion)), suggestion: txt.mysqlMessages.useALargerTypeBigint }),
  '1366': (m) => ({ title: txt.mysqlMessages.invalidValueForTheColumn, explanation: txt.mysqlMessages.theValueCantBeConverted(name(m.column, txt.unnamed.theColumn)) }),
  '1265': (m) => ({ title: txt.mysqlMessages.dataTruncated, explanation: txt.mysqlMessages.theValueOfWasTruncated(name(m.column, txt.unnamed.theColumn)) }),
  '1292': (m) => /'0000-00-00/.test(m.message) && m.severity === 'error' ? { title: txt.mysqlMessages.zeroDateNotAllowed, explanation: txt.mysqlMessages.theServerRejectsZeroDates, suggestion: txt.mysqlMessages.useNullOrARealDate } : ({ title: txt.mysqlMessages.valueConvertedOrIgnored, explanation: txt.mysqlMessages.aValueWasntInThe, suggestion: txt.mysqlMessages.checkTheFormatDatesAs }),
  '1365': () => ({ title: txt.mysqlMessages.divisionByZero, explanation: txt.mysqlMessages.theStatementDividesByZero, suggestion: txt.mysqlMessages.useNullifDivisor0To }),
  '3140': () => ({ title: txt.mysqlMessages.invalidJson, explanation: txt.mysqlMessages.theTextIsntAValid }),

  // Ejecución y transacciones
  '1792': READONLY,
  '1290': () => ({ title: txt.mysqlMessages.theServerDoesntAllowIt, explanation: txt.mysqlMessages.theServerIsConfiguredTo }),
  '1205': () => ({ title: txt.mysqlMessages.lockWaitTimedOut, explanation: txt.mysqlMessages.anotherTransactionHadTheRows, suggestion: txt.mysqlMessages.runItAgainIfIt }),
  '1213': () => ({ title: txt.mysqlMessages.deadlock, explanation: txt.mysqlMessages.twoTransactionsWereBlockingEach, suggestion: txt.mysqlMessages.runItAgain }),
  '1317': () => ({ title: txt.mysqlMessages.queryInterrupted, explanation: txt.mysqlMessages.theQueryStoppedBeforeFinishing }),
  '3024': () => ({ title: txt.mysqlMessages.queryTimedOut, explanation: txt.mysqlMessages.theQueryExceededTheMaximum, suggestion: txt.mysqlMessages.raiseTheTimeoutInThe }),
  '1969': () => ({ title: txt.mysqlMessages.queryTimedOut, explanation: txt.mysqlMessages.theQueryExceededTheMaximum2, suggestion: txt.mysqlMessages.raiseTheTimeoutInThe }),
  '1153': () => ({ title: txt.mysqlMessages.packetTooLarge, explanation: txt.mysqlMessages.theDataExceedsTheServers }),
  '1114': (m) => ({ title: txt.mysqlMessages.tableFull, explanation: txt.mysqlMessages.cantTakeMoreRowsDisk(name(single(m.message), txt.unnamed.theTableStart)) }),

  // Advertencias habituales en SHOW WARNINGS
  '1287': () => ({ title: txt.mysqlMessages.deprecatedSyntax, explanation: txt.mysqlMessages.theStatementUsesSomethingMySQL }),
}

// Notas (SHOW WARNINGS de nivel Note) que comparten número con un error, con otro sentido.
const NOTES: Record<string, Entry> = {
  '1051': () => ({ title: txt.mysqlMessages.theTableDidntExist, explanation: txt.mysqlMessages.dropIfExistsDidntFind }),
  '1050': () => ({ title: txt.mysqlMessages.theTableAlreadyExisted, explanation: txt.mysqlMessages.createIfNotExistsDid }),
  '1008': () => ({ title: txt.mysqlMessages.theDatabaseDidntExist, explanation: txt.mysqlMessages.dropDatabaseIfExistsDidnt }),
}

/** MySQL, MariaDB y TiDB: por número de error del servidor. */
export const explainMysqlMessage: MessageExplainer = (m) => {
  if (!m.code) return undefined
  const entry = (m.severity === 'notice' && NOTES[m.code]) || BY_CODE[m.code]
  return entry?.(m)
}
