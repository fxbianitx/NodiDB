# 08 Historial (`history`)

Barra lateral (Mod 2). Guarda lo que se ejecuta en el editor (correcto, con error o cancelado) y los guardados de filas.

- Agrupado por día: SQL, conexión, duración, filas y hora.
- **Buscar** por SQL o nombre de conexión. **Filtrar** por conexión (empieza en la de la ventana) y por estado.
- Un clic muestra el SQL completo y el error, si lo hubo. Doble clic lo abre en una pestaña.
- **Menú:** Abrir en nueva pestaña · Insertar en la pestaña actual · Guardar como consulta · Copiar SQL · Eliminar del
  historial.
- **Limpiar historial** borra todas las entradas, tras confirmar.

Se conservan 500 entradas. En Ajustes › Consultas se cambia el máximo o se deja de guardar. Se guarda en este equipo, con el
SQL tal cual: si una consulta lleva un dato sensible escrito, queda ahí.

## Preguntas frecuentes

### ¿Cómo recupero una consulta que ejecuté ayer?

Abre el historial con Mod 2, búscala por su texto y haz doble clic: se abre en una pestaña.

### ¿Puedo desactivar el historial?

Sí, en Ajustes › Consultas › Guardar historial.

## En el código

Comandos: `list_history`, `add_history_entry`, `delete_history_entry`, `clear_history`, `import_history`.
