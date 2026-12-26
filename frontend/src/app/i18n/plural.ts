/** `plural('1', 'fila', 'filas')` → «1 fila». El número puede venir ya con formato («1.234»). */
export const plural = (n: number | string, one: string, many: string): string => `${n} ${String(n) === '1' ? one : many}`
