/** Abreviaturas que usa MySQL Workbench para tipos con nombre largo (el resto se muestra en mayúsculas). */
const RULES: [RegExp, string][] = [
  [/^character varying(\(.+\))?$/, 'VARCHAR$1'],
  [/^character(\(.+\))?$/, 'CHAR$1'],
  [/^timestamp(\(\d+\))? with(out)? time zone$/, 'TIMESTAMP$1'],
  [/^timestamptz$/, 'TIMESTAMP'],
  [/^time(\(\d+\))? with(out)? time zone$/, 'TIME$1'],
  [/^integer$/, 'INT'],
  [/^numeric(\(.+\))?$/, 'DECIMAL$1'],
  [/^double precision$/, 'DOUBLE'],
]

/** Tipo de una columna tal como lo escribe Workbench: VARCHAR(50), INT, TIMESTAMP… */
export function workbenchType(dataType: string): string {
  const t = dataType.trim().toLowerCase()
  for (const [re, out] of RULES) if (re.test(t)) return t.replace(re, out).toUpperCase()
  return t.toUpperCase()
}
