# 02 Explorador (`explorer`)

Árbol de la barra lateral (Mod 1): esquema › Tablas, Vistas y Funciones › columnas. Cada nivel se carga al abrirlo.

- **Selector de base de datos**, en los motores que tienen varias. La base elegida es la que usan las consultas.
- **Botones:** Refrescar, Colapsar todo y Filtrar.
- **Filtrar tablas** busca por nombre en todos los esquemas de la base, sin distinguir mayúsculas ni acentos; carga los que falten.
- Cada tabla muestra sus filas estimadas. Al pasar el ratón: esquema, filas, tamaño y comentario, si el motor los da.
- Las columnas indican su tipo y si son clave primaria o foránea.

## Ratón y teclado

| Acción | Qué hace |
|---|---|
| Clic en Tablas, Vistas o Funciones | Abre o cierra la carpeta |
| Doble clic en una tabla o vista | Abre sus datos |
| ↑ ↓ Inicio Fin | Mover la selección |
| → ← | Abrir y cerrar un nivel |
| Enter | Abrir la tabla, o desplegar el nivel |

## Menú contextual

- **Tabla o vista:** Abrir datos · Ver estructura · Ver DDL · Nueva consulta SELECT · Ver diagrama ER · Copiar nombre ·
  Copiar nombre completo · Refrescar.
- **Esquema:** Ver diagrama ER del esquema · Refrescar.
- **Columna o función:** Copiar nombre.

«Nueva consulta SELECT» escribe una consulta de las primeras 100 filas con la sintaxis del motor (`LIMIT`, `TOP` o `FIRST`),
sin ejecutarla. Los nombres llevan las comillas de cada motor cuando las necesitan (`"Año fiscal"`, `` `order` ``, `[User]`).

## Preguntas frecuentes

### ¿Cómo busco una tabla?

Con «Filtrar» en el explorador, o con Mod K escribiendo `@` y parte del nombre.

### ¿Por qué el número de filas no es exacto?

Porque es la estimación que da el servidor: contarlas todas cada vez sería lento. Si acabas de llenar la tabla, puede salir 0
hasta que el servidor actualice sus estadísticas.

### ¿Dónde están las particiones de PostgreSQL?

Dentro de su tabla: solo sale la principal, con la suma de filas y tamaño. Sus nombres están en la pestaña DDL.

## En el código

Comandos: `list_databases`, `list_schemas`, `list_tables`, `list_columns`, `list_functions`, `get_table_details`,
`get_table_ddl`. El catálogo que carga (`useSchemaCatalog`) lo usan también el autocompletado y la paleta.
