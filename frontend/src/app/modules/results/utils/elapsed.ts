import { withDecimalMark } from '@/app/utils/format'

/** "2,4 s" */
export const formatElapsed = (ms: number): string => `${withDecimalMark((ms / 1000).toFixed(1))} s`
