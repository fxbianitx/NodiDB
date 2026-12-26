import type { DbMessage } from '@/app/api'
import type { ExplainedMessage, MessageExplainer } from '../../engine.types'
import { name, quoted, tableOf } from './helpers'
import { txt } from '../../../i18n'

type Entry = (m: DbMessage) => ExplainedMessage

const quoteHint = () => txt.postgresMessages.ifTheNameHasUppercase

// SQLSTATE concretos (https://www.postgresql.org/docs/current/errcodes-appendix.html).
const BY_CODE: Record<string, Entry> = {
  // Avisos habituales
  '00000': () => ({ title: txt.postgresMessages.serverMessage, explanation: txt.postgresMessages.theServerOrAFunction }),
  '01000': () => ({ title: txt.postgresMessages.serverWarning, explanation: txt.postgresMessages.theStatementRanButThe }),
  '01003': () => ({ title: txt.postgresMessages.nullValuesWereIgnored, explanation: txt.postgresMessages.anAggregateFunctionSumAvg, suggestion: txt.postgresMessages.useCoalesceCol0If }),
  '01004': () => ({ title: txt.postgresMessages.textTruncated, explanation: txt.postgresMessages.aValueWasLongerThan }),
  '01P01': () => ({ title: txt.postgresMessages.deprecatedFeature, explanation: txt.postgresMessages.theStatementUsesSomethingPostgreSQL }),
  '02000': () => ({ title: txt.postgresMessages.noData, explanation: txt.postgresMessages.theOperationFoundNoRows }),

  // Conexión y autenticación
  '08001': () => ({ title: txt.postgresMessages.couldntConnect, explanation: txt.postgresMessages.theClientCouldntEstablishA, suggestion: txt.postgresMessages.checkTheHostThePort }),
  '08006': () => ({ title: txt.postgresMessages.connectionLost, explanation: txt.postgresMessages.theConnectionToTheServer, suggestion: txt.postgresMessages.reconnectAndRunTheQuery }),
  '28P01': () => ({ title: txt.postgresMessages.wrongPassword, explanation: txt.postgresMessages.theServerRejectedThisUsers, suggestion: txt.postgresMessages.checkThePasswordInThe }),
  '28000': (m) => ({ title: txt.postgresMessages.accessDenied, explanation: txt.postgresMessages.theServerDoesntAllowThis(m.detail ? '' : txt.unnamed.usuallyPgHba), suggestion: txt.postgresMessages.checkTheUserTheDatabase }),
  '3D000': (m) => ({ title: txt.postgresMessages.theDatabaseDoesntExist, explanation: txt.postgresMessages.theresNoDatabaseCalledOn(name(quoted(m.message), txt.unnamed.calledThat)), suggestion: txt.postgresMessages.fixTheDatabaseNameIn }),
  '53300': () => ({ title: txt.postgresMessages.tooManyConnections, explanation: txt.postgresMessages.theServerReachedItsMaximum, suggestion: txt.postgresMessages.closeConnectionsYoureNotUsing }),
  '57P03': () => ({ title: txt.postgresMessages.theServerIsntAcceptingConnections, explanation: txt.postgresMessages.postgreSQLIsStartingUpShutting, suggestion: txt.postgresMessages.waitAFewSecondsAnd }),
  '57P01': () => ({ title: txt.postgresMessages.theServerClosedTheConnection, explanation: txt.postgresMessages.anAdministratorOrARestart, suggestion: txt.postgresMessages.reconnect }),

  // Objetos que no existen
  '42P01': (m) => ({ title: txt.postgresMessages.theTableDoesntExist, explanation: txt.postgresMessages.theresNoTableOrView(name(tableOf(m), txt.unnamed.withThatName)), suggestion: txt.postgresMessages.checkTheNameOrQualify(quoteHint()) }),
  '42703': (m) => ({ title: txt.postgresMessages.theColumnDoesntExist, explanation: txt.postgresMessages.theColumnIsntIn(name(m.column ?? quoted(m.message), txt.unnamed.inQuestion), name(m.table ?? quoted(m.message, 1), txt.unnamed.theQueryTables)), suggestion: txt.postgresMessages.checkTheNameInThe(quoteHint()) }),
  '42883': (m) => ({ title: txt.postgresMessages.theFunctionDoesntExist, explanation: txt.postgresMessages.theresNoFunctionThatAccepts(name(quoted(m.message), '')), suggestion: m.hint ? undefined : txt.postgresMessages.checkTheNameAndAdd }),
  '3F000': (m) => ({ title: txt.postgresMessages.theSchemaDoesntExist, explanation: txt.postgresMessages.theresNoSchemaInThis(name(quoted(m.message), txt.unnamed.withThatName)) }),
  '42704': (m) => ({ title: txt.postgresMessages.theObjectDoesntExist, explanation: txt.postgresMessages.couldntFindTypeIndexRole(name(quoted(m.message), txt.unnamed.thatObjectNamed)) }),

  // Sintaxis y ambigüedad
  '42601': (m) => ({ title: txt.postgresMessages.syntaxError, explanation: txt.postgresMessages.postgreSQLDoesntUnderstandTheStatement(quoted(m.message) ? txt.unnamed.near(name(quoted(m.message), '')) : ''), suggestion: txt.postgresMessages.checkCommasParenthesesQuotesAnd }),
  '42702': (m) => ({ title: txt.postgresMessages.ambiguousColumn, explanation: txt.postgresMessages.theColumnExistsInMore(name(m.column ?? quoted(m.message), '')), suggestion: txt.postgresMessages.prefixItWithTheTables }),
  '42725': () => ({ title: txt.postgresMessages.ambiguousFunction, explanation: txt.postgresMessages.severalVersionsOfTheFunction, suggestion: txt.postgresMessages.addExplicitCastsToThe }),
  '42803': () => ({ title: txt.postgresMessages.missingGroupBy, explanation: txt.postgresMessages.aColumnAppearsInThe, suggestion: txt.postgresMessages.addItToGroupBy }),
  '42804': (m) => ({ title: txt.postgresMessages.incompatibleTypes, explanation: txt.postgresMessages.theValueIsntOfThe(m.column ? txt.unnamed.forColumn(name(m.column, '')) : ''), suggestion: txt.postgresMessages.convertTheValueWithType }),
  '42846': () => ({ title: txt.postgresMessages.conversionNotAllowed, explanation: txt.postgresMessages.theresNoConversionBetweenThose }),
  '42P18': () => ({ title: txt.postgresMessages.undeterminedType, explanation: txt.postgresMessages.postgreSQLCantInferTheType, suggestion: txt.postgresMessages.specifyTheTypeWithType }),

  // Objetos duplicados (en avisos: «ya existe, se omite» con IF NOT EXISTS)
  '42P07': (m) => m.severity === 'error'
    ? { title: txt.postgresMessages.theTableAlreadyExists, explanation: txt.postgresMessages.theresAlreadyARelationIn(name(tableOf(m), txt.unnamed.withThatName)), suggestion: txt.postgresMessages.useAnotherNameOrCreate }
    : { title: txt.postgresMessages.alreadyExistedSkipped, explanation: txt.postgresMessages.alreadyExistedSoTheStatement(name(tableOf(m), txt.unnamed.theObjectStart)) },
  '42701': (m) => ({ title: txt.postgresMessages.duplicateColumn, explanation: txt.postgresMessages.theColumnAlreadyExistsIn(name(quoted(m.message), '')) }),
  '42710': (m) => ({ title: txt.postgresMessages.theObjectAlreadyExists, explanation: txt.postgresMessages.theresAlreadyAnObject(name(quoted(m.message), txt.unnamed.withThatName)) }),
  '42P06': (m) => ({ title: txt.postgresMessages.theSchemaAlreadyExists, explanation: txt.postgresMessages.theresAlreadyASchema(name(quoted(m.message), txt.unnamed.withThatName)) }),
  '42P04': (m) => ({ title: txt.postgresMessages.theDatabaseAlreadyExists, explanation: txt.postgresMessages.theresAlreadyADatabase(name(quoted(m.message), txt.unnamed.withThatName)) }),

  // Permisos
  '42501': (m) => ({ title: txt.postgresMessages.permissionDenied, explanation: txt.postgresMessages.yourUserHasNoPermission(name(tableOf(m), txt.unnamed.thatObject)), suggestion: txt.postgresMessages.askTheAdministratorForThe }),

  // Restricciones e integridad
  '23505': (m) => ({ title: txt.postgresMessages.duplicateValue, explanation: txt.postgresMessages.theresAlreadyARowWith(name(m.table, txt.unnamed.theTable), name(m.constraint, txt.unnamed.uniqueConstraint)), suggestion: txt.postgresMessages.useAnotherValueUpdateThe }),
  '23503': (m) => ({ title: txt.postgresMessages.invalidReferenceForeignKey, explanation: txt.postgresMessages.pointsToARowThat(name(m.table, txt.unnamed.theTableStart), name(m.constraint, '')), suggestion: txt.postgresMessages.createTheReferencedRowFirst }),
  '23502': (m) => ({ title: txt.postgresMessages.missingRequiredValue, explanation: txt.postgresMessages.theColumnOfDoesntAllow(name(m.column, ''), name(m.table, txt.unnamed.theTable)), suggestion: txt.postgresMessages.provideAValueForThat }),
  '23514': (m) => ({ title: txt.postgresMessages.failsAConditionCheck, explanation: txt.postgresMessages.theValueFailsTheConstraint(name(m.constraint, 'CHECK'), name(m.table, txt.unnamed.theTable)), suggestion: txt.postgresMessages.seeTheConstraintsDefinitionIn }),
  '23P01': (m) => ({ title: txt.postgresMessages.conflictWithAnotherRowExclusion, explanation: txt.postgresMessages.theRowOverlapsAnotherOne(name(m.constraint, txt.unnamed.exclusionConstraint)) }),

  // Datos no válidos
  '22P02': (m) => ({ title: txt.postgresMessages.invalidValueFormat, explanation: txt.postgresMessages.cantConvertToTheExpected(name(quoted(m.message), txt.unnamed.theValue)), suggestion: txt.postgresMessages.checkTheFormatNumbersWithout }),
  '22003': () => ({ title: txt.postgresMessages.numberOutOfRange, explanation: txt.postgresMessages.theNumberIsTooLarge, suggestion: txt.postgresMessages.useAWiderTypeBigint }),
  '22001': () => ({ title: txt.postgresMessages.textTooLong, explanation: txt.postgresMessages.theTextExceedsTheColumns, suggestion: txt.postgresMessages.shortenItOrWidenThe }),
  '22012': () => ({ title: txt.postgresMessages.divisionByZero, explanation: txt.postgresMessages.anExpressionDividesByZero, suggestion: txt.postgresMessages.guardItWithNullifDivisor }),
  '22007': () => ({ title: txt.postgresMessages.invalidDateOrTime, explanation: txt.postgresMessages.theTextIsntInA, suggestion: txt.postgresMessages.useTheIsoFormat2026 }),
  '22008': () => ({ title: txt.postgresMessages.dateOutOfRange, explanation: txt.postgresMessages.theDateOrTimeDoesnt }),
  '22023': () => ({ title: txt.postgresMessages.invalidParameter, explanation: txt.postgresMessages.aFunctionArgumentHasA }),
  '21000': () => ({ title: txt.postgresMessages.theSubqueryReturnedSeveralRows, explanation: txt.postgresMessages.aSubqueryUsedAsA, suggestion: txt.postgresMessages.addLimit1AMore }),

  // Transacciones
  '25006': () => ({ title: txt.postgresMessages.readOnlyConnection, explanation: txt.postgresMessages.theConnectionIsInRead, suggestion: txt.postgresMessages.turnOffReadOnlyIn }),
  '25P02': () => ({ title: txt.postgresMessages.transactionAborted, explanation: txt.postgresMessages.anEarlierErrorLeftThe, suggestion: txt.postgresMessages.runRollbackAndRepeatThe }),
  '40001': () => ({ title: txt.postgresMessages.concurrencyConflict, explanation: txt.postgresMessages.anotherTransactionChangedTheSame, suggestion: txt.postgresMessages.runItAgain }),
  '40P01': () => ({ title: txt.postgresMessages.deadlock, explanation: txt.postgresMessages.twoTransactionsWereWaitingFor, suggestion: txt.postgresMessages.runItAgain }),
  '55P03': () => ({ title: txt.postgresMessages.couldntGetTheLock, explanation: txt.postgresMessages.anotherSessionHasTheRow, suggestion: txt.postgresMessages.waitForItToFinish }),

  // Cancelación y límites
  '57014': (m) => /timeout/i.test(m.message)
    ? { title: txt.postgresMessages.timeLimitReached, explanation: txt.postgresMessages.theQueryExceededTheMaximum, suggestion: txt.postgresMessages.optimizeItIndexesFiltersOr }
    : { title: txt.postgresMessages.queryCanceled, explanation: txt.postgresMessages.theQueryStoppedBeforeFinishing },
  '53100': () => ({ title: txt.postgresMessages.diskFull, explanation: txt.postgresMessages.theServerRanOutOf }),
  '53200': () => ({ title: txt.postgresMessages.outOfMemory, explanation: txt.postgresMessages.theServerDidntHaveEnough, suggestion: txt.postgresMessages.reduceTheAmountOfData }),
  '54000': () => ({ title: txt.postgresMessages.serverLimitExceeded, explanation: txt.postgresMessages.theStatementExceedsAnInternal }),
  '0A000': () => ({ title: txt.postgresMessages.notSupported, explanation: txt.postgresMessages.thisPostgreSQLVersionOrConfiguration }),

  // PL/pgSQL
  P0001: () => ({ title: txt.postgresMessages.errorRaisedByAFunction, explanation: txt.postgresMessages.aFunctionOrTriggerRaised }),
  P0002: () => ({ title: txt.postgresMessages.noRowsIntoStrict, explanation: txt.postgresMessages.aSelectIntoStrictFound }),
  P0003: () => ({ title: txt.postgresMessages.tooManyRowsIntoStrict, explanation: txt.postgresMessages.aSelectIntoStrictFound2 }),
}

// Clases de SQLSTATE (los dos primeros caracteres), para códigos sin entrada propia.
const BY_CLASS: Record<string, ExplainedMessage> = {
  '01': { get title() { return txt.postgresMessages.serverWarning }, get explanation() { return txt.postgresMessages.theStatementRanButWith } },
  '08': { get title() { return txt.postgresMessages.connectionProblem }, get explanation() { return txt.postgresMessages.communicationWithTheServerFailed } },
  '0A': { get title() { return txt.postgresMessages.notSupported }, get explanation() { return txt.postgresMessages.theServerDoesntSupportThis } },
  '22': { get title() { return txt.postgresMessages.invalidData }, get explanation() { return txt.postgresMessages.aValueIsntValidFor } },
  '23': { get title() { return txt.postgresMessages.constraintViolated }, get explanation() { return txt.postgresMessages.theOperationBreaksOneOf } },
  '25': { get title() { return txt.postgresMessages.invalidTransactionState }, get explanation() { return txt.postgresMessages.theOperationIsntAllowedIn } },
  '28': { get title() { return txt.postgresMessages.authenticationFailed }, get explanation() { return txt.postgresMessages.theServerDidntAcceptThe } },
  '40': { get title() { return txt.postgresMessages.transactionRolledBack }, get explanation() { return txt.postgresMessages.theServerRolledBackThe }, get suggestion() { return txt.postgresMessages.runItAgain } },
  '42': { get title() { return txt.postgresMessages.syntaxOrAccessError }, get explanation() { return txt.postgresMessages.theStatementIsntValidOr } },
  '53': { get title() { return txt.postgresMessages.insufficientResources }, get explanation() { return txt.postgresMessages.theServerIsShortOn } },
  '54': { get title() { return txt.postgresMessages.limitExceeded }, get explanation() { return txt.postgresMessages.theStatementExceedsAServer } },
  '55': { get title() { return txt.postgresMessages.objectUnavailable }, get explanation() { return txt.postgresMessages.theObjectIsntInA } },
  '57': { get title() { return txt.postgresMessages.operatorIntervention }, get explanation() { return txt.postgresMessages.theOperationWasInterruptedCancellation } },
  '58': { get title() { return txt.postgresMessages.systemError }, get explanation() { return txt.postgresMessages.failureOutsidePostgreSQLDiskFile } },
  XX: { get title() { return txt.postgresMessages.internalServerError }, get explanation() { return txt.postgresMessages.internalPostgreSQLFailureItMay } },
  P0: { get title() { return txt.postgresMessages.plPgSQLError }, get explanation() { return txt.postgresMessages.aFunctionOrTriggerFailed } },
}

export const explainPostgresMessage: MessageExplainer = (m) => {
  if (!m.code) return undefined
  const entry = BY_CODE[m.code]
  if (entry) return entry(m)
  return BY_CLASS[m.code.slice(0, 2)]
}
