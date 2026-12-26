import { editor } from './editor'
import { engineFields } from './engineFields'
import { engines } from './engines'
import { general } from './general'
import { messagesMssql } from './messagesMssql'
import { messagesMysql } from './messagesMysql'
import { messagesPostgres } from './messagesPostgres'
import { messagesSqlite } from './messagesSqlite'

export const es = { ...editor, ...engineFields, ...engines, ...general, ...messagesMssql, ...messagesMysql, ...messagesPostgres, ...messagesSqlite }
