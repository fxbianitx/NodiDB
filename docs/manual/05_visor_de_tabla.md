# 05 Visor de tabla (`table-viewer`)

Una pestaña por tabla o vista, con cuatro secciones. Arriba: Refrescar, Exportar (en Datos), Ver en diagrama y Abrir en
consulta.

## Datos

- **Páginas** de 50, 100 (por defecto), 500 o 1.000 filas. Solo se pide la que se ve. Se abre ordenada por la clave primaria.
- **Total de filas:** se cuenta después de mostrar la página, para no hacerla esperar ni cargar el servidor:
  - Sin filtros, desde 200.000 filas vale la estimación del servidor («~5.000.000»).
  - Con filtros se cuenta hasta 200.000 filas y como mucho 3 segundos; si hay más, dice «más de 200.000».
  - «Contar todas» las cuenta sin tope y se puede cancelar. En SQLite y DuckDB, que son archivos locales, solo hay límite de tiempo.
- **Lo que ya no hace falta se para también en el servidor:** al cambiar de filtro o de página, o al cerrar la pestaña. En libSQL
  se corta la conexión, pero no se puede asegurar que el servidor pare.
- **Filtros visuales**, unidos con AND: `=`, `≠`, `>`, `<`, `≥`, `≤`, LIKE, ILIKE, IN, NOT IN, IS NULL, IS NOT NULL y BETWEEN.
- **WHERE a mano**, para lo que no cubren los filtros. Nunca puede escribir, tampoco en una conexión que sí puede.
- **Ver SQL generado:** la consulta exacta, con botón de copiar.
- **Seguir una clave foránea:** el icono de la celda abre la tabla referenciada, filtrada por ese valor.
- Todo lo de la rejilla está en [Resultados](04_resultados.md); cambiar datos, en [Edición de filas](06_edicion_de_filas.md).

## Estructura, Relaciones y DDL

- **Estructura:** columnas (tipo, nulos, valor por defecto, clave, comentario) e índices (columnas, único, método).
- **Relaciones:** a qué tablas apunta y cuáles la referencian; un clic abre la otra tabla. También «Ver en diagrama».
- **DDL:** el `CREATE` de la tabla; se puede copiar o abrir en consulta. En PostgreSQL incluye sus secuencias y particiones, para
  poder ejecutarlo en otra base. Los tipos propios (ENUM) no van incluidos.

La sección, la página, el orden y los filtros se recuerdan por tabla.

## Preguntas frecuentes

### ¿Cómo filtro una tabla?

Elige columna, operador y valor sobre la tabla. Para condiciones con `OR` o funciones, usa «Escribir WHERE a mano».

### ¿Ver una tabla enorme carga el servidor?

Poco: solo se pide la página que ves. Filtrar u ordenar por una columna sin índice sí puede obligar al servidor a recorrerla
entera, hasta el tiempo máximo de la conexión.

### ¿Cómo veo el `CREATE TABLE`?

En la pestaña DDL de la tabla.

## En el código

Comandos: `get_table_data`, `count_table_rows`, `cancel_query`, `get_table_details`, `get_table_ddl`.
