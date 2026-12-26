import { formatCompact } from '@/app/utils/format'
import { txt } from '../i18n'

export const formatCompactRows = (n: number): string => txt.rowsLabel.rows(formatCompact(n))
