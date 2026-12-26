import type { ExplainedMessage, MessageExplainer } from '../../engine.types'
import type { DbMessage } from '@/app/api'
import { name } from './helpers'
import { txt } from '../../../i18n'

type Entry = (m: DbMessage) => ExplainedMessage

const quoteHint = () => txt.mssqlMessages.inSqlServerTextGoes
const TIMEOUT: Entry = () => ({ title: txt.mssqlMessages.lockWaitTimedOut, explanation: txt.mssqlMessages.anotherSessionHadTheRows, suggestion: txt.mssqlMessages.runItAgainIfIt })

/** Texto entre comillas simples del mensaje: «Cannot open database 'x'» → x. */
const single = (text: string, index = 0): string | undefined => [...text.matchAll(/'([^']*)'/g)][index]?.[1]

// Números de error de SQL Server (https://learn.microsoft.com/sql/relational-databases/errors-events/database-engine-events-and-errors).
const BY_CODE: Record<string, Entry> = {
  // Conexión y acceso
  '18456': () => ({ title: txt.mssqlMessages.wrongUsernameOrPassword, explanation: txt.mssqlMessages.theServerRejectedTheLogin, suggestion: txt.mssqlMessages.checkTheUsernameAndPassword }),
  '4060': (m) => ({ title: txt.mssqlMessages.cantOpenTheDatabase, explanation: txt.mssqlMessages.theDatabaseDoesntExistOr(name(single(m.message), txt.unnamed.inQuestion)), suggestion: txt.mssqlMessages.fixTheDatabaseNameIn }),
  '916': () => ({ title: txt.mssqlMessages.noAccessToTheDatabase, explanation: txt.mssqlMessages.yourLoginHasNoUser, suggestion: txt.mssqlMessages.askTheAdministratorForAccess }),
  '229': () => ({ title: txt.mssqlMessages.permissionDenied, explanation: txt.mssqlMessages.yourUserIsntAllowedTo, suggestion: txt.mssqlMessages.askTheAdministratorForThe }),
  '262': () => ({ title: txt.mssqlMessages.permissionDenied, explanation: txt.mssqlMessages.theOperationNeedsAPermission }),
  '40613': () => ({ title: txt.mssqlMessages.databaseUnavailable, explanation: txt.mssqlMessages.theAzureSqlDatabaseIsnt, suggestion: txt.mssqlMessages.waitAFewSecondsAnd }),

  // Objetos que no existen o ya existen
  '208': (m) => ({ title: txt.mssqlMessages.theTableDoesntExist, explanation: txt.mssqlMessages.theresNoTableOrView(name(m.table, txt.unnamed.withThatName), m.schema ? txt.unnamed.inSchema(name(m.schema, '')) : ''), suggestion: txt.mssqlMessages.checkTheNameTheSchema }),
  '207': (m) => ({ title: txt.mssqlMessages.theColumnDoesntExist, explanation: txt.mssqlMessages.theColumnIsntInThe(name(m.column, txt.unnamed.inQuestion)), suggestion: txt.mssqlMessages.checkTheNameInThe(quoteHint()) }),
  '209': (m) => ({ title: txt.mssqlMessages.ambiguousColumn, explanation: txt.mssqlMessages.theColumnExistsInMore(name(m.column, '')), suggestion: txt.mssqlMessages.prefixItWithTheTables }),
  '2812': (m) => ({ title: txt.mssqlMessages.theProcedureDoesntExist, explanation: txt.mssqlMessages.theresNoProcedureInThis(name(single(m.message), txt.unnamed.withThatName)), suggestion: txt.mssqlMessages.checkTheNameTheSchema2 }),
  '4121': () => ({ title: txt.mssqlMessages.theFunctionDoesntExist, explanation: txt.mssqlMessages.theFunctionWasntFoundThe, suggestion: txt.mssqlMessages.scalarFunctionsAreCalledWith }),
  '2714': (m) => ({ title: txt.mssqlMessages.theObjectAlreadyExists, explanation: txt.mssqlMessages.theresAlreadyAnObjectCalled(name(single(m.message), txt.unnamed.calledThat)), suggestion: txt.mssqlMessages.useAnotherNameOrDrop }),
  '3701': () => ({ title: txt.mssqlMessages.theObjectDoesntExist, explanation: txt.mssqlMessages.itCantBeDroppedIt, suggestion: txt.mssqlMessages.useDropIfExistsIf }),

  // Sintaxis
  '102': () => ({ title: txt.mssqlMessages.syntaxError, explanation: txt.mssqlMessages.sqlServerDoesntUnderstandThe, suggestion: txt.mssqlMessages.checkCommasParenthesesAndReserved(quoteHint()) }),
  '156': () => ({ title: txt.mssqlMessages.syntaxError, explanation: txt.mssqlMessages.theresAReservedWordWhere, suggestion: txt.mssqlMessages.ifItsANamePut(quoteHint()) }),
  '105': () => ({ title: txt.mssqlMessages.unclosedQuotes, explanation: txt.mssqlMessages.aQuotedTextIsNever, suggestion: txt.mssqlMessages.insideATextASingle }),
  '8120': () => ({ title: txt.mssqlMessages.missingGroupBy, explanation: txt.mssqlMessages.aColumnAppearsInThe, suggestion: txt.mssqlMessages.addItToGroupBy }),
  '512': () => ({ title: txt.mssqlMessages.theSubqueryReturnsSeveralRows, explanation: txt.mssqlMessages.aSingleValueWasExpected, suggestion: txt.mssqlMessages.useInInsteadOfOr }),
  '137': () => ({ title: txt.mssqlMessages.undeclaredVariable, explanation: txt.mssqlMessages.theStatementUsesAVariable, suggestion: txt.mssqlMessages.declareItWithDeclareIn }),
  '111': () => ({ title: txt.mssqlMessages.mustBeAloneInIts, explanation: txt.mssqlMessages.createProcedureFunctionTriggerOr, suggestion: txt.mssqlMessages.separateItFromTheRest }),
  '1033': () => ({ title: txt.mssqlMessages.orderByNotAllowedHere, explanation: txt.mssqlMessages.viewsSubqueriesAndCTEsCant, suggestion: txt.mssqlMessages.sortInTheOuterQuery }),

  // Integridad
  '2627': (m) => ({ title: txt.mssqlMessages.duplicateValue, explanation: txt.mssqlMessages.theresAlreadyARowWith(name(m.table, txt.unnamed.theTable), name(m.constraint, txt.unnamed.uniqueConstraint)), suggestion: txt.mssqlMessages.useAnotherValueOrUpdate }),
  '2601': (m) => ({ title: txt.mssqlMessages.duplicateValue, explanation: txt.mssqlMessages.theresAlreadyARowWith2(name(m.table, txt.unnamed.theTable), name(m.constraint, '')), suggestion: txt.mssqlMessages.useAnotherValueOrUpdate }),
  '547': (m) => ({
    title: /check/i.test(m.message) ? txt.mssqlMessages.checkConstraintViolated : txt.mssqlMessages.invalidReferenceForeignKey,
    explanation: /check/i.test(m.message)
      ? txt.mssqlMessages.aValueBreaksTheTables(name(m.constraint, 'CHECK'))
      : txt.mssqlMessages.theRowPointsToOne(name(m.constraint, txt.unnamed.foreignKeyConstraint), m.table ? txt.unnamed.tableSuffix(name(m.table, '')) : ''),
    suggestion: /check/i.test(m.message) ? txt.mssqlMessages.checkTheAllowedValuesIn : txt.mssqlMessages.createTheReferencedRowFirst,
  }),
  '515': (m) => ({ title: txt.mssqlMessages.missingRequiredValue, explanation: txt.mssqlMessages.theColumnDoesntAllowNull(name(m.column, txt.unnamed.inQuestion)), suggestion: txt.mssqlMessages.giveTheColumnAValue }),
  '544': () => ({ title: txt.mssqlMessages.identityColumn, explanation: txt.mssqlMessages.youCantWriteAValue, suggestion: txt.mssqlMessages.removeTheColumnFromThe }),

  // Datos
  '2628': (m) => ({ title: txt.mssqlMessages.textTooLong, explanation: txt.mssqlMessages.theValueDoesntFitIn(name(m.column, txt.unnamed.inQuestion)), suggestion: txt.mssqlMessages.shortenItOrMakeThe }),
  '8152': () => ({ title: txt.mssqlMessages.textTooLong, explanation: txt.mssqlMessages.aValueDoesntFitIn, suggestion: txt.mssqlMessages.shortenItOrMakeThe }),
  '245': () => ({ title: txt.mssqlMessages.valueCantBeConverted, explanation: txt.mssqlMessages.aTextCouldntBeConverted, suggestion: txt.mssqlMessages.checkTheTypeOfThe }),
  '241': () => ({ title: txt.mssqlMessages.invalidDate, explanation: txt.mssqlMessages.aTextCouldntBeConverted2, suggestion: txt.mssqlMessages.writeDatesAsYyyyMm }),
  '242': () => ({ title: txt.mssqlMessages.dateOutOfRange, explanation: txt.mssqlMessages.theDateDoesntExistOr }),
  '8115': () => ({ title: txt.mssqlMessages.numberOutOfRange, explanation: txt.mssqlMessages.theValueDoesntFitIn2, suggestion: txt.mssqlMessages.useALargerTypeBigint }),
  '8114': () => ({ title: txt.mssqlMessages.valueCantBeConverted, explanation: txt.mssqlMessages.aValueCouldntBeConverted }),
  '8134': () => ({ title: txt.mssqlMessages.divisionByZero, explanation: txt.mssqlMessages.theStatementDividesByZero, suggestion: txt.mssqlMessages.useNullifDivisor0To }),
  '13609': () => ({ title: txt.mssqlMessages.invalidJson, explanation: txt.mssqlMessages.theTextIsntAValid }),

  // Ejecución y transacciones
  '1222': TIMEOUT,
  '1205': () => ({ title: txt.mssqlMessages.deadlock, explanation: txt.mssqlMessages.twoTransactionsWereBlockingEach, suggestion: txt.mssqlMessages.runItAgain }),
  '3906': () => ({ title: txt.mssqlMessages.readOnlyDatabase, explanation: txt.mssqlMessages.theDatabaseDoesntAcceptWrites }),
  '266': () => ({ title: txt.mssqlMessages.unclosedTransaction, explanation: txt.mssqlMessages.theNumberOfBeginTran, suggestion: txt.mssqlMessages.closeEveryTransactionInThe }),
  '3902': () => ({ title: txt.mssqlMessages.noOpenTransaction, explanation: txt.mssqlMessages.commitWithoutAPreviousBegin }),
  '9002': () => ({ title: txt.mssqlMessages.transactionLogFull, explanation: txt.mssqlMessages.theDatabaseLogIsOut, suggestion: txt.mssqlMessages.askTheAdministratorToBack }),
}

/** SQL Server y Azure SQL: por número de error del servidor. */
export const explainMssqlMessage: MessageExplainer = (m) => (m.code ? BY_CODE[m.code]?.(m) : undefined)
