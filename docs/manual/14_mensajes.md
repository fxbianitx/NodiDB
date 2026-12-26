# 14 Mensajes de la base de datos (`db-messages`)

Todos los errores, advertencias y avisos salen con la misma ficha:

- **Qué ha pasado, por qué y qué hacer**, en lenguaje claro, para los errores más comunes.
- **El mensaje original del servidor**, que nunca se traduce, con su código, detalle, pista, tabla, columna, restricción y
  línea, si los da.
- **Botón de copiar**, para pedir ayuda: lleva el mensaje, el código, el motor y la versión de NodiDB, sin la consulta ni datos de
  la conexión.

Hay catálogo de explicaciones para PostgreSQL (también CockroachDB), MySQL (también MariaDB y TiDB), SQL Server y SQLite
(también libSQL). En ClickHouse, DuckDB y Firebird se muestra el mensaje original con una explicación genérica.

Los avisos que no son errores (`RAISE NOTICE`, `SHOW WARNINGS`, `PRINT`…) aparecen con el resultado.

## Preguntas frecuentes

### ¿Por qué el error sale en inglés?

La explicación va en tu idioma, pero el mensaje original del servidor nunca se traduce: así puedes buscarlo tal cual.

### ¿Qué hago si no entiendo un error?

Pulsa el botón de copiar y pégalo donde pidas ayuda. No incluye tu consulta ni los datos de la conexión.

## En el código

No tiene comandos. El tipo es `DbMessage`; cada motor aporta su `explainMessage` en
`connections/engines/shared/messages/`.
