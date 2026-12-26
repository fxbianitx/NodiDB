import { common } from '@/app/i18n'
import { txt } from '../i18n'

export const ROW_HEIGHT = 24
export const INDENT_PX = 12
export const BASE_PADDING_PX = 8
export const VIRTUALIZE_THRESHOLD = 500

export const FOLDER_LABELS = {
  get tables() { return common.tables },
  get views() { return common.views },
  get functions() { return txt.explorerConstants.functions },
} as const
