# 03 Editor SQL (`query-editor`)

Una pestaña por consulta, con el editor Monaco. Usa la conexión de la ventana y la base elegida en el explorador.

## Ejecutar

| Acción | Atajo | Qué ejecuta |
|---|---|---|
| Ejecutar | Mod Enter (también F5 en Windows y Linux) | La selección; si no hay, todo |
| Ejecutar sentencia actual | Mod Mayús Enter | La sentencia donde está el cursor, que se ve resaltada |
| Ejecutar todo / Ejecutar selección | Menú junto a «Ejecutar» | Lo que dice su nombre |
| Explicar plan | Menú o paleta | El plan de la selección o de la sentencia actual, sin ejecutarla |
| Cancelar | Botón, mientras se ejecuta | Para la consulta también en el servidor |

- Varias sentencias dan un resultado cada una. En SQL Server se admiten scripts con `GO`.
- **Transacciones:** `BEGIN … COMMIT` tiene que ir en la misma ejecución. Si el script termina, o falla, con la transacción
  abierta, se deshace y sale un aviso. Una consulta dentro de la transacción ve sus cambios sin confirmarlos.
- **Límite de filas** por pestaña: 100, 500, 1.000 (por defecto), 5.000 o el máximo (10.000). «Cargar más» trae la página siguiente
  volviendo a ejecutar la sentencia.
- **Tiempo máximo:** el de la conexión y, si no lo tiene, el de Ajustes › Consultas (60 s).
- **Explicar plan** envía `EXPLAIN …` (en SQLite y libSQL, `EXPLAIN QUERY PLAN …`). En SQL Server, NodiDB lo convierte en `SHOWPLAN_ALL` (un solo lote, sin `GO`), también
  si se escribe a mano. En Firebird la opción no aparece: su driver no puede pedir el plan.

## Escribir

- **Autocompletado** de palabras SQL, esquemas, tablas y vistas. Tras `alias.` o `tabla.`, las columnas; tras `esquema.`,
  sus tablas.
- **Formatear** (Mod Mayús F), con el dialecto del motor.
- **Guardar** (Mod S): la primera vez pide nombre; después actualiza la consulta guardada.
- Si falla, el error se subraya en su línea y «Ir al error» lleva el cursor allí, cuando el motor da la posición.

## Avisos antes de ejecutar

| Aviso | Cuándo | Se puede quitar |
|---|---|---|
| Bloqueo de solo lectura | La conexión es de solo lectura y hay una escritura. No se ejecuta nada | Solo cambiando la conexión |
| Cambio masivo | `DELETE` o `UPDATE` sin `WHERE`, `TRUNCATE`, `DROP` o `ALTER TABLE … DROP`, en cualquier entorno | Ajustes › Consultas |
| Escribir en producción | Cualquier escritura en Producción | Ajustes › Consultas |
| Consulta pesada | En Producción y Preproducción, si el plan estima 1.000.000 de filas o más sin índice | Ajustes › Consultas, también el umbral |

El aviso de consulta pesada solo funciona en PostgreSQL, CockroachDB, MySQL, MariaDB y TiDB, y con una sola sentencia. Si el plan tarda más de 3 s o falla, se ejecuta sin aviso.

El bloqueo del editor es una ayuda: quién impide escribir de verdad está en [Motores](16_motores.md).

## Preguntas frecuentes

### ¿Cómo ejecuto solo una parte del SQL?

Selecciónala y pulsa Mod Enter. Para la sentencia donde está el cursor, Mod Mayús Enter.

### ¿Por qué solo veo 1.000 filas?

Es el límite por defecto, para no cargar tablas enteras. Se cambia en la propia pestaña, hasta 10.000, y «Cargar más» trae las
siguientes. Al exportar salen todas.

### ¿Cómo paro una consulta que tarda?

Con «Cancelar»: se para también en el servidor. Además, cada consulta tiene un tiempo máximo de 60 segundos, que se cambia en
Ajustes o en la conexión.

### ¿Por qué se deshizo mi transacción?

Porque el `COMMIT` tiene que ir en la misma ejecución que el `BEGIN`. Si el script termina con la transacción abierta, se deshace
y sale un aviso.

## En el código

Comandos: `run_query`, `cancel_query`, `estimate_query`. Reglas en `utils/readOnlyGuard.ts` y `utils/riskGuard.ts`. Cada
ejecución terminada va al [historial](08_historial.md).
