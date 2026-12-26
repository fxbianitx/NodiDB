# 06 Edición de filas (`editing`)

Se edita en la sección Datos del visor de tabla. Los resultados del editor SQL no se editan.

## Cuándo se puede

Motores: PostgreSQL, MySQL, MariaDB, TiDB, SQL Server, SQLite y CockroachDB. Además hace falta que:

- la conexión no esté en «Solo lectura» y el servidor admita escrituras (no sea una réplica);
- sea una tabla, no una vista, con clave primaria que no sea binaria ni un array;
- el usuario tenga permisos. Se consultan al servidor, por separado para cambiar, añadir y borrar.

La barra de estado dice si se puede escribir y por qué no. Al pulsarla se cambia «Solo lectura» al momento.

## Qué se puede hacer

| Acción | Cómo |
|---|---|
| Editar una celda | Doble clic, Enter o F2. Tab pasa a la siguiente, Esc cancela |
| Poner NULL | Menú › Establecer a NULL |
| Añadir fila | Botón o menú «Añadir fila» |
| Borrar filas | Menú o Mod ⌫ sobre la selección |
| Descartar una fila | Menú › Descartar cambios de esta fila |
| Guardar todo / Descartar todo | Barra flotante; Mod S guarda |

**Editor según el tipo:** casilla para booleanos, lista para valores fijos (ENUM, CHECK), calendario con hora para fechas,
editor amplio para JSON (formatear y compactar, sin redondear números grandes; Mod Enter aplica) y lista de valores de la otra tabla para claves foráneas. Los números se
validan al escribir.

## Cómo se guarda

- Nada se escribe hasta pulsar Guardar. Mientras tanto se ve qué ha cambiado, también en otras páginas.
- Todo va en **una transacción**: o se guarda todo, o nada.
- Si otra persona cambió la fila entretanto, no se sobrescribe: se avisa.
- Un valor que llegó recortado por su tamaño no se puede editar: se explica.
- Si falla, se marca la fila culpable y los cambios siguen ahí.
- En Producción se enseña antes la sentencia exacta y pide confirmación (se desactiva en Ajustes).
- Cada guardado queda en el historial. Cerrar la pestaña, la ventana o la app (⌘Q) con
  cambios pendientes pide confirmación.

Los agentes de IA nunca pueden editar.

## Preguntas frecuentes

### ¿Por qué no puedo editar una tabla?

Lo dice la barra de estado. Lo habitual: la conexión está en «Solo lectura», la tabla no tiene clave primaria, es una vista, tu
usuario no tiene permiso o el motor es solo para consultar (ClickHouse, DuckDB, Firebird y libSQL).

### ¿Puedo editar el resultado de una consulta?

No. Abre la tabla con doble clic y edítala allí, o escribe un `UPDATE`.

### ¿Se guarda cada cambio al momento?

No. Se acumulan hasta pulsar Guardar, y se guardan todos o ninguno. Antes puedes descartarlos.

## En el código

Comandos: `get_connection_access`, `get_table_access`, `update_rows`. Los cambios pendientes viven en memoria: se pierden al
cerrar la app.
