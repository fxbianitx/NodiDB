# 09 Consultas guardadas (`saved-queries`)

Barra lateral › Guardados (Mod 3), junto a los [diagramas](07_diagrama_er.md).

- **Guardar** con Mod S en el editor: nombre, descripción, carpeta y si se asocia a la conexión actual.
- Se ven las de la conexión de la ventana y las que no tienen conexión.
- Organizadas en carpetas, con buscador.
- **Menú:** Abrir · Renombrar (F2) · Duplicar · Mover a carpeta… · Copiar SQL · Eliminar.
- Una pestaña abierta desde una consulta guardada queda vinculada: Mod S la actualiza sin preguntar, y cerrar con cambios pide
  confirmación.
- **En varias ventanas:** lo que se guarda en una se ve en las demás. Si la consulta cambió en otra ventana desde que se abrió,
  Mod S no la pisa: pregunta si reemplazarla o guardar una nueva. Si se borró, ofrece guardarla como nueva.

## Preguntas frecuentes

### ¿Cómo guardo una consulta para usarla otro día?

Con Mod S en el editor. Queda en Guardados, en la carpeta que elijas.

### ¿Puedo compartirlas con mi equipo?

No directamente: se guardan solo en tu equipo. Puedes copiar el SQL desde su menú.

## En el código

Comandos: `list_saved_queries`, `save_saved_query`, `delete_saved_query`, `import_saved_queries`.
