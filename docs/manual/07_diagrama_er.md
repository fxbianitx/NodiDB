# 07 Diagrama ER (`er-diagram`)

Dibuja las tablas de un esquema y sus claves foráneas, y las coloca solo para que las líneas se crucen lo menos posible.

**Abrirlo:** menú de un esquema (completo), menú de una tabla (enfocado en ella y sus vecinas), «Ver en diagrama» en el visor,
o la paleta.

## Barra de herramientas

- **Buscar tabla** y recuento de tablas y relaciones.
- **Qué mostrar:** todas las columnas, solo claves o solo nombres.
- **Vecinas** (con foco): directas, hasta 2 niveles o todas las conectadas. Se puede quitar el foco.
- Alejar, acercar y ajustar a la vista.
- **Más opciones:** distribuir en horizontal o vertical, reorganizar (descarta lo movido a mano), leyenda y volver a leer el
  esquema.

## En el lienzo

- Arrastrar tablas: su posición se recuerda por esquema.
- Pasar el ratón por una tabla resalta sus padres e hijas; por una línea, explica la relación.
- Un clic abre el detalle: columnas con filtro, a qué apunta y quién la referencia. Doble clic abre la tabla.
- Las tablas con más de 12 columnas se pliegan («+N más»).
- Minimapa y leyenda.

**Menú de una tabla:** Abrir datos · Ver estructura · Nueva consulta SELECT · Centrar en sus relaciones. En un diagrama
guardado, también Añadir tablas relacionadas y Quitar del diagrama.

## Guardar

«Guardar» le pone nombre y conserva tablas, posiciones, vista y zoom; desde entonces cada cambio se guarda solo. Está en
Guardados › Diagramas, donde se puede abrir, renombrar, duplicar y eliminar. Si una tabla ya no existe en la base, avisa.

## Exportar

- **Imagen:** PNG, PNG con fondo transparente o SVG. Un diagrama muy grande sale en PNG a tamaño reducido, y se avisa.
- **Texto:** Mermaid (`.mmd`), DBML o SQL (`CREATE TABLE`), a archivo o al portapapeles. Los nombres con espacios o
  mayúsculas van entre comillas; en las columnas de Mermaid, que no las admite, el espacio pasa a `_`.

## Estilos

NodiDB, SQL Server (como Management Studio) y MySQL (como Workbench). Se eligen en [Ajustes](12_ajustes.md).

## Preguntas frecuentes

### ¿Cómo genero el diagrama de una base que ya existe?

Clic derecho en el esquema › «Ver diagrama ER del esquema». Se dibuja solo a partir de las claves foráneas.

### ¿Puedo exportarlo a Mermaid o DBML?

Sí, y también a PNG, SVG y SQL. A PDF, no.

### ¿Por qué no salen líneas entre mis tablas?

Porque no tienen claves foráneas declaradas en la base. NodiDB no adivina relaciones por el nombre de las columnas.

### ¿Puedo diseñar tablas nuevas en el diagrama?

No. El diagrama enseña lo que hay en la base; no crea ni cambia tablas.

## En el código

Comandos: `get_schema_relations`, `list_saved_diagrams`, `get_saved_diagram`, `create_saved_diagram`, `update_saved_diagram`,
`delete_saved_diagram`, `get_er_layout`, `save_er_layout`, `import_diagrams`. La distribución la calcula ELK.
