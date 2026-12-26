# 10 Paleta de comandos y atajos (`command-palette`)

**Mod K** o la caja de búsqueda de la barra superior. Encuentra aunque se escriban solo algunas letras, y pone
delante el grupo que más se parece a lo escrito.

| Se escribe | Busca en |
|---|---|
| Texto | Acciones, otras conexiones, tablas y consultas guardadas |
| `>` | Solo acciones |
| `@` | Solo tablas |
| `#` | Solo consultas guardadas |
| Nada | Acciones y las 5 últimas consultas |

## Todos los atajos

| Acción | macOS | Windows y Linux |
|---|---|---|
| Paleta de comandos | ⌘K | Ctrl K |
| Nueva consulta | ⌘T | Ctrl T |
| Ejecutar | ⌘Enter | Ctrl Enter o F5 |
| Ejecutar sentencia actual | ⌘⇧Enter | Ctrl Mayús Enter |
| Formatear SQL | ⌘⇧F | Ctrl Mayús F |
| Guardar consulta o filas | ⌘S | Ctrl S |
| Cerrar pestaña | ⌘W | Ctrl W o Ctrl F4 |
| Reabrir pestaña cerrada | ⌘⇧T | Ctrl Mayús T |
| Pestaña siguiente | Ctrl Tab o ⌘⌥→ | Ctrl Tab o Ctrl AvPág |
| Pestaña anterior | Ctrl ⇧Tab o ⌘⌥← | Ctrl Mayús Tab o Ctrl RePág |
| Cambiar de conexión | ⌘O | Ctrl O |
| Nueva ventana | ⌘⇧N | Ctrl Mayús N |
| Explorador, Historial, Guardados | ⌘1, ⌘2, ⌘3 | Ctrl 1, Ctrl 2, Ctrl 3 |
| Barra lateral / panel inferior | ⌘B / ⌘J | Ctrl B / Ctrl J |
| Ajustes | ⌘, | Ctrl , |
| Acercar, alejar, tamaño normal | ⌘+, ⌘−, ⌘0 | Ctrl +, Ctrl −, Ctrl 0 |

Los de la rejilla están en [Resultados](04_resultados.md) y [Edición de filas](06_edicion_de_filas.md). En la app se ven en
Ajustes › Atajos; no se pueden cambiar.

**Sin atajo, solo en la paleta o los menús:** explicar plan de ejecución, desconectar, ver el diagrama ER del esquema y elegir
tema de color.

## Preguntas frecuentes

### ¿Cuál es el atajo para ejecutar?

⌘Enter en macOS y Ctrl Enter en Windows y Linux. Para una sola sentencia, añade Mayús.

### ¿Puedo cambiar los atajos?

No, todavía no.

## En el código

Cada módulo registra sus comandos en `commands/commandRegistry.ts`; la paleta, Ajustes › Atajos y los atajos globales leen ese
registro. Las teclas están en `utils/shortcuts.ts`.
