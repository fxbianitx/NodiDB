import type { DbMessage, DbSeverity } from '@/app/api'
import { findEngine, type ExplainedMessage } from '@/app/modules/connections'
import { APP_ENGINE } from './toDbMessage'
import { common } from '@/app/i18n'
import { txt } from '../i18n'

export const SEVERITY_LABEL: Record<DbSeverity, string> = {
  get error() { return common.error },
  get warning() { return txt.explain.warning },
  get notice() { return txt.explain.notice },
  get info() { return txt.explain.information },
}

// Errores propios de NodiDB (códigos de AppError en Rust).
const APP_MESSAGES: Record<string, (m: DbMessage) => ExplainedMessage> = {
  CONNECTION: () => ({ title: txt.explain.couldntConnect, explanation: txt.explain.nodiDBCouldntReachTheDatabase, suggestion: txt.explain.checkTheHostPortSsl }),
  CANCELLED: () => ({ title: txt.explain.queryCanceled, explanation: txt.explain.theQueryStoppedBeforeFinishing }),
  LOCAL_DB: () => ({ title: txt.explain.errorInNodiDBsData, explanation: txt.explain.theLocalDatabaseWhereNodiDB }),
  INVALID_DATA: () => ({ title: txt.explain.invalidData, explanation: txt.explain.dataArrivedInAnUnexpected }),
  NO_DRIVER: () => ({ title: txt.explain.engineNotAvailableYet, explanation: txt.explain.thisEngineDoesntHaveA }),
  // Estos traen en el texto el detalle concreto; la explicación es ese texto.
  TIMEOUT: (m) => ({ title: txt.explain.timedOut, explanation: m.message, suggestion: txt.explain.raiseTheTimeoutInThe }),
  SSL: (m) => ({ title: txt.explain.sslProblem, explanation: m.message, suggestion: txt.explain.checkTheSslModeAnd }),
  PGPASS: (m) => ({ title: txt.explain.problemWithPgpass, explanation: m.message, suggestion: txt.explain.formatPerLineHostPort }),
  UNSUPPORTED: (m) => ({ title: txt.explain.notAvailableYet, explanation: m.message }),
  VALIDATION: (m) => ({ title: txt.explain.missingInformation, explanation: m.message }),
  NOT_FOUND: (m) => ({ title: txt.explain.notFound, explanation: m.message }),
  FILE_IN_USE: (m) => ({ title: txt.explain.theFileIsInUse, explanation: m.message }),
  KEYRING: (m) => ({ title: txt.explain.systemKeychainError, explanation: m.message }),
  // Edición de filas.
  READ_ONLY: (m) => ({ title: txt.explain.cantBeModified, explanation: m.message }),
  CONFLICT: (m) => ({ title: txt.explain.theRowChangedWhileYou, explanation: m.message, suggestion: txt.explain.reloadTheTableToSee }),
  ROW_NOT_FOUND: (m) => ({ title: txt.explain.theRowNoLongerExists, explanation: m.message, suggestion: txt.explain.someoneDeletedItOrChanged }),
  ROW_NOT_UNIQUE: (m) => ({ title: txt.explain.theRowIsntUnique, explanation: m.message }),
  SECRET_MISSING: (m) => ({ title: txt.explain.missingPassword, explanation: m.message, suggestion: txt.explain.enterItAgainInThe }),
}

const GENERIC: Record<DbSeverity, ExplainedMessage> = {
  error: { get title() { return txt.explain.theDatabaseReturnedAnError }, get explanation() { return txt.explain.theOperationDidntComplete } },
  warning: { get title() { return txt.explain.serverWarning }, get explanation() { return txt.explain.theOperationCompletedButThe } },
  notice: { get title() { return txt.explain.serverNotice }, get explanation() { return txt.explain.informationalMessageTheOperationWent } },
  info: { get title() { return txt.explain.serverInformation }, get explanation() { return txt.explain.informationalMessageFromTheServer } },
}

/**
 * Explicación de un mensaje: el catálogo del motor (estrategia `explainMessage` del registro) y, si no lo
 * conoce, una genérica según la gravedad. Nunca falla.
 */
export function explain(m: DbMessage): ExplainedMessage {
  if (m.engine === APP_ENGINE) {
    const own = m.code ? APP_MESSAGES[m.code] : undefined
    return own ? own(m) : { title: txt.explain.somethingWentWrong, explanation: m.message }
  }
  return findEngine(m.engine)?.explainMessage?.(m) ?? GENERIC[m.severity]
}

/** El texto original solo aporta si dice algo distinto de la explicación. */
export const showsOriginal = (m: DbMessage, e: ExplainedMessage) => m.engine !== APP_ENGINE || m.message !== e.explanation
