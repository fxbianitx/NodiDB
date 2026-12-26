import type { DbMessage } from '@/app/api'
import type { ExplainedMessage, MessageExplainer } from '../../engine.types'
import { name } from './helpers'
import { txt } from '../../../i18n'

type Entry = (m: DbMessage) => ExplainedMessage

const READONLY: Entry = () => ({ title: txt.sqliteMessages.readOnlyConnection, explanation: txt.sqliteMessages.theFileWasOpenedIn, suggestion: txt.sqliteMessages.turnOffReadOnlyIn })

// Códigos de resultado (https://sqlite.org/rescode.html).
const BY_CODE: Record<string, Entry> = {
  SQLITE_CONSTRAINT_UNIQUE: (m) => ({ title: txt.sqliteMessages.duplicateValue, explanation: txt.sqliteMessages.theresAlreadyARowWith(name(m.column, txt.unnamed.theColumn), name(m.table, txt.unnamed.theTable)), suggestion: txt.sqliteMessages.useAnotherValueOrInsert }),
  SQLITE_CONSTRAINT_PRIMARYKEY: (m) => ({ title: txt.sqliteMessages.duplicatePrimaryKey, explanation: txt.sqliteMessages.theresAlreadyARowWith2(name(m.table, txt.unnamed.theTable)), suggestion: txt.sqliteMessages.useAnotherKeyOrLet }),
  SQLITE_CONSTRAINT_ROWID: (m) => ({ title: txt.sqliteMessages.duplicatePrimaryKey, explanation: txt.sqliteMessages.theresAlreadyARowWith3(name(m.table, txt.unnamed.theTable)) }),
  SQLITE_CONSTRAINT_NOTNULL: (m) => ({ title: txt.sqliteMessages.missingRequiredValue, explanation: txt.sqliteMessages.theColumnOfDoesntAllow(name(m.column, ''), name(m.table, txt.unnamed.theTable)), suggestion: txt.sqliteMessages.provideAValueOrDefine }),
  SQLITE_CONSTRAINT_FOREIGNKEY: () => ({ title: txt.sqliteMessages.invalidReferenceForeignKey, explanation: txt.sqliteMessages.theRowPointsToOne, suggestion: txt.sqliteMessages.createTheReferencedRowFirst }),
  SQLITE_CONSTRAINT_CHECK: (m) => ({ title: txt.sqliteMessages.failsAConditionCheck, explanation: txt.sqliteMessages.theValueFailsTheConstraint(name(m.constraint, 'CHECK')), suggestion: txt.sqliteMessages.seeTheDefinitionInThe }),
  SQLITE_CONSTRAINT_DATATYPE: (m) => ({ title: txt.sqliteMessages.wrongDataType, explanation: txt.sqliteMessages.theColumnBelongsToA(name(m.column, '')) }),
  SQLITE_CONSTRAINT_TRIGGER: () => ({ title: txt.sqliteMessages.rejectedByATrigger, explanation: txt.sqliteMessages.aTriggerCanceledTheOperation }),
  SQLITE_CONSTRAINT: () => ({ title: txt.sqliteMessages.constraintViolated, explanation: txt.sqliteMessages.theOperationBreaksOneOf }),
  SQLITE_READONLY: READONLY,
  SQLITE_READONLY_DBMOVED: () => ({ title: txt.sqliteMessages.theFileWasMoved, explanation: txt.sqliteMessages.theDatabaseFileChangedLocation, suggestion: txt.sqliteMessages.reconnect }),
  SQLITE_BUSY: () => ({ title: txt.sqliteMessages.databaseBusy, explanation: txt.sqliteMessages.anotherProcessIsWritingTo, suggestion: txt.sqliteMessages.waitAMomentAndTry }),
  SQLITE_LOCKED: () => ({ title: txt.sqliteMessages.tableLocked, explanation: txt.sqliteMessages.anotherOperationOnThisSame }),
  SQLITE_CANTOPEN: () => ({ title: txt.sqliteMessages.couldntOpenTheFile, explanation: txt.sqliteMessages.theFileDoesntExistThe, suggestion: txt.sqliteMessages.checkThePathInThe }),
  SQLITE_NOTADB: () => ({ title: txt.sqliteMessages.notASQLiteDatabase, explanation: txt.sqliteMessages.theFileExistsButIsnt, suggestion: txt.sqliteMessages.pickTheRightFileOr }),
  SQLITE_CORRUPT: () => ({ title: txt.sqliteMessages.damagedFile, explanation: txt.sqliteMessages.sQLiteFoundCorruptDataIn, suggestion: txt.sqliteMessages.restoreACopyOrTry }),
  SQLITE_FULL: () => ({ title: txt.sqliteMessages.diskFull, explanation: txt.sqliteMessages.theresNoSpaceLeftTo }),
  SQLITE_TOOBIG: () => ({ title: txt.sqliteMessages.valueTooLarge, explanation: txt.sqliteMessages.aTextOrBlobExceeds }),
  SQLITE_MISMATCH: () => ({ title: txt.sqliteMessages.wrongDataType, explanation: txt.sqliteMessages.theValueIsntCompatibleFor }),
  SQLITE_RANGE: () => ({ title: txt.sqliteMessages.parameterOutOfRange, explanation: txt.sqliteMessages.aParameterWasPassedWith }),
  SQLITE_AUTH: () => ({ title: txt.sqliteMessages.operationNotAuthorized, explanation: txt.sqliteMessages.sQLitesAuthorizerDeniedTheOperation }),
  SQLITE_PERM: () => ({ title: txt.sqliteMessages.permissionDenied, explanation: txt.sqliteMessages.theSystemDoesntAllowThe }),
  SQLITE_IOERR: () => ({ title: txt.sqliteMessages.readOrWriteError, explanation: txt.sqliteMessages.theOperatingSystemFailedTo }),
  SQLITE_SCHEMA: () => ({ title: txt.sqliteMessages.theSchemaChanged, explanation: txt.sqliteMessages.theDatabaseStructureChangedWhile, suggestion: txt.sqliteMessages.runTheQueryAgain }),
}

// SQLITE_ERROR es genérico: el tipo real se deduce del texto del motor.
const BY_TEXT: [RegExp, Entry][] = [
  [/no such table/i, (m) => ({ title: txt.sqliteMessages.theTableDoesntExist, explanation: txt.sqliteMessages.theresNoTableOrView(name(m.table, txt.unnamed.withThatName), m.schema && m.schema !== 'main' ? txt.unnamed.inAttached(name(m.schema, '')) : ''), suggestion: txt.sqliteMessages.checkTheNameInThe })],
  [/no such column/i, (m) => ({ title: txt.sqliteMessages.theColumnDoesntExist, explanation: txt.sqliteMessages.theColumnIsntIn(name(m.column, txt.unnamed.inQuestion), name(m.table, txt.unnamed.theQueryTables)), suggestion: txt.sqliteMessages.checkTheNameInThe2 })],
  [/no such function/i, () => ({ title: txt.sqliteMessages.theFunctionDoesntExist, explanation: txt.sqliteMessages.sQLiteDoesntHaveThatFunction, suggestion: txt.sqliteMessages.lookForTheEquivalentAt })],
  [/syntax error|incomplete input/i, () => ({ title: txt.sqliteMessages.syntaxError, explanation: txt.sqliteMessages.sQLiteDoesntUnderstandTheStatement, suggestion: txt.sqliteMessages.checkCommasParenthesesQuotesAnd })],
  [/ambiguous column name/i, (m) => ({ title: txt.sqliteMessages.ambiguousColumn, explanation: txt.sqliteMessages.theColumnExistsInMore(name(m.column, '')), suggestion: txt.sqliteMessages.prefixItWithTheTables })],
  [/already exists/i, (m) => ({ title: txt.sqliteMessages.alreadyExists, explanation: txt.sqliteMessages.theresAlreadyAnObject(name(m.table, txt.unnamed.withThatName)), suggestion: txt.sqliteMessages.useAnotherNameOrCreate })],
  [/misuse of aggregate/i, () => ({ title: txt.sqliteMessages.misusedAggregate, explanation: txt.sqliteMessages.anAggregateFunctionCountSum, suggestion: txt.sqliteMessages.moveItToHavingOr })],
  [/datatype mismatch/i, () => ({ title: txt.sqliteMessages.wrongDataType, explanation: txt.sqliteMessages.theValueIsntCompatibleWith })],
  [/readonly|read-only/i, READONLY],
]

export const explainSqliteMessage: MessageExplainer = (m) => {
  const entry = (m.code && BY_CODE[m.code]) || BY_TEXT.find(([re]) => re.test(m.message))?.[1]
  return entry ? entry(m) : undefined
}
