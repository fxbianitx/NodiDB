# Módulos de NodiDB: qué hace cada uno

Una ficha por módulo con todo lo que se puede hacer hoy, sacado del código. Lo que está en el código pero no funciona, o
funciona a medias, está en [Límites conocidos](18_limites_conocidos.md), no mezclado aquí.

Describe el código de la rama `desarrollo`, que va por delante de la última versión publicada (ver `CHANGELOG.md`).

| Ficha | Módulo en `frontend/src/app/modules/` | Para qué sirve |
|---|---|---|
| [00 Instalar y empezar](00_empezar.md) | — | Instalar, primera conexión y primera consulta |
| [01 Conexiones](01_conexiones.md) | `connections` | Crear, probar, guardar y abrir conexiones |
| [02 Explorador](02_explorador.md) | `explorer` | Ver bases, esquemas, tablas, vistas, funciones y columnas |
| [03 Editor SQL](03_editor_sql.md) | `query-editor` | Escribir y ejecutar consultas, con sus avisos |
| [04 Resultados](04_resultados.md) | `results` | La rejilla: seleccionar, copiar, filtrar y exportar |
| [05 Visor de tabla](05_visor_de_tabla.md) | `table-viewer` | Datos, estructura, relaciones y DDL de una tabla |
| [06 Edición de filas](06_edicion_de_filas.md) | `editing` | Cambiar, añadir y borrar filas |
| [07 Diagrama ER](07_diagrama_er.md) | `er-diagram` | Dibujar el esquema, guardarlo y exportarlo |
| [08 Historial](08_historial.md) | `history` | Lo que se ha ejecutado |
| [09 Consultas guardadas](09_consultas_guardadas.md) | `saved-queries` | Biblioteca de consultas |
| [10 Paleta y atajos](10_paleta_y_atajos.md) | `command-palette` | Buscar y lanzar cualquier acción; todos los atajos |
| [11 Espacio de trabajo](11_espacio_de_trabajo.md) | `workspace` | Pestañas, paneles, barra de estado y ventanas |
| [12 Ajustes](12_ajustes.md) | `settings` | Todas las opciones, con su valor por defecto |
| [13 Agentes de IA](13_agentes_de_ia.md) | `agents` | Servidor MCP y enlaces `nodidb://` |
| [14 Mensajes de la base](14_mensajes.md) | `db-messages` | Errores y avisos explicados |
| [15 Actualizaciones](15_actualizaciones.md) | `updates` | Buscar e instalar versiones nuevas |
| [16 Motores](16_motores.md) | `connections/engines` y `backend/…/drivers` | Qué admite cada base de datos |
| [17 Backend](17_backend.md) | `backend/src/` | Módulos en Rust, comandos y datos en disco |
| [18 Límites conocidos](18_limites_conocidos.md) | — | Lo que falta o no funciona |

En las fichas, **Mod** es ⌘ en macOS y Ctrl en Windows y Linux.

## También es el manual de la web

Estas fichas, salvo la 17, son las páginas de `/manual` en la web (que está en otro repositorio) y el archivo `llms-full.txt` que leen las IA. La web las toma de
aquí al compilar, en español, y de [`en/`](en/) en inglés.

- No se publican las secciones «En el código», «Sin comprobar» y «Añadir uno», ni los comentarios `<!-- -->`.
- **Mod** se escribe en la web como «⌘/Ctrl».
- La compilación falla si a una ficha en inglés le falta una sección, un punto o una fila que sí está en español.
- «Preguntas frecuentes» recoge lo que preguntaría una persona, con la respuesta completa en cada una: es lo que mejor
  encuentran los buscadores y las IA.

## Al cambiar algo

Quien añada, quite o cambie una función actualiza su ficha en el mismo commit, también en `en/`. Los argumentos y tipos de cada comando no se
repiten aquí: están en [el contrato](../arquitectura/comandos.md).
