# 04 Resultados (`results`)

La rejilla se usa en dos sitios: el panel de resultados del editor y los datos del [visor de tabla](05_visor_de_tabla.md).
Solo dibuja las filas visibles.

## Panel inferior (Mod J)

- **Resultados:** una pestaña por conjunto de filas, con filas, duración y «Limitado a N filas» si hay más.
- **Mensajes:** registro de lo ejecutado, con los avisos de la base de datos. Se puede limpiar.

## Seleccionar

| Acción | Resultado |
|---|---|
| Clic y arrastrar | Celdas |
| Clic o arrastrar en # | Filas completas |
| Mod clic en la cabecera | Columna |
| Mayús clic, Mayús flechas | Ampliar la selección |
| Flechas, Inicio, Fin, RePág, AvPág | Moverse; con Mod, Inicio y Fin van a la primera y última fila |
| Mod A / Esc | Todo / nada |

Con dos o más celdas, la barra de estado muestra recuento y, si hay números, suma, media, mínimo y máximo.

## Copiar

- **Mod C** copia con tabuladores (se pega en Excel). **Mod Mayús C** incluye la cabecera.
- **Menú contextual:** copiar como CSV, JSON, Markdown o INSERT, y copiar nombres de columnas.

## Columnas y filtros

- Clic en la cabecera ordena; su menú (botón o clic derecho) permite ordenar, ocultar, copiar el nombre y filtrar por esa columna.
- El borde cambia el ancho; doble clic lo ajusta al contenido. «Columnas» muestra u oculta.
- **Filtrar por este valor / Excluir este valor** desde una celda. Con NULL: «Es NULL» y «No es NULL».
- En el editor, orden y filtros actúan sobre las filas ya cargadas. En el visor de tabla los hace el servidor.
- Cabeceras: llave para la clave primaria, enlace para la foránea (solo en el visor de tabla) y candado para columnas con nombre de contraseña. El candado
  **solo avisa: no oculta el valor**.

## Visor de celda

Doble clic o Enter (si la celda no se puede editar), o «Ver valor». Muestra el texto completo, el JSON en árbol y un botón de
copiar. Los textos enormes se recortan en pantalla, pero se copian enteros.

Cuando los textos grandes de un resultado suman más de 64 MB, los siguientes llegan ya recortados (terminan en
«… [recortado: 2.0 MB en total]»): así no se agota la memoria. Para verlos enteros, filtra por esa fila o exporta.

## Exportar a archivo

CSV, TSV, JSON, SQL (INSERT), Markdown o Excel (`.xlsx`).

- Los binarios salen enteros: `0x…`, o el literal del motor en SQL. En Excel, si no caben en una celda, solo su tamaño.
- En JSON, si dos columnas se llaman igual, la segunda sale como `nombre_2`.
- El SQL se escribe con los literales del motor de origen (listas, `bit`, JSON…) y se puede volver a cargar en él.
- El INSERT lleva el nombre de la tabla solo si la consulta lee de una; si no, `tabla`.
- Si falla o se cancela, el archivo que ya existiera se queda como estaba.

- Exporta **todas** las filas, no solo las cargadas: vuelve a ejecutar la consulta en solo lectura.
- Muestra el progreso y se puede cancelar; si falla, borra el archivo a medias.
- Excel pasa a otra hoja tras 1.048.576 filas y admite 16.384 columnas.

## Preguntas frecuentes

### ¿Cómo exporto a Excel?

Pulsa «Exportar» y elige Excel (`.xlsx`). Salen todas las filas de la consulta, no solo las que ves.

### ¿Cómo paso datos a otra base?

Exporta en SQL: crea un archivo con sentencias `INSERT` que puedes ejecutar en otra base del mismo motor.

### ¿Por qué Excel cambia mis datos al pegarlos?

Excel convierte lo que se pega: `00123` pasa a `123`. Exporta a `.xlsx` para conservarlos tal cual.

## En el código

Comandos: `export_data` y `cancel_query`; el progreso llega con el evento `export-progress`.
