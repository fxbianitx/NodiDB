# 13 Agentes de IA (`agents`)

Permite que Claude, Cursor, VS Code y otros trabajen con las conexiones guardadas, **siempre en solo lectura**. La guía
completa, con ejemplos, está en [Agentes de IA](../agentes_ia.md).

## En Ajustes › Agentes de IA

- **Permitir agentes de IA:** desactivado por defecto.
- **Puerto** (47615) y **clave**, que se puede copiar o regenerar.
- **Rechazar consultas pesadas** a partir de un número de filas, en Producción y Preproducción.
- **Conectar con un clic:** Claude Code, Claude Desktop, Cursor, VS Code y Claude Code en WSL. Solo toca la entrada `nodidb` de
  su configuración y antes guarda una copia.
- **Configuración manual** para otros clientes.

## Lo que puede usar un agente

| Herramienta | Qué hace |
|---|---|
| `list_connections` | Nombre, motor, entorno, base y si es de solo lectura. Nunca contraseñas |
| `list_databases` | Bases de una conexión |
| `list_tables` | Tablas y vistas, con filas estimadas |
| `describe_table` | Columnas, índices y relaciones |
| `query` | Una sentencia de lectura. 100 filas por defecto, 1.000 como máximo; los textos largos se recortan |
| `open_table` | Abre una tabla en NodiDB, filtrada |
| `open_query` | Deja una consulta escrita, **sin ejecutarla** |

NodiDB tiene que estar abierta. El servidor solo escucha en este equipo y exige la clave.

## Enlaces `nodidb://`

`nodidb://open?…` abre una tabla con filtros y `nodidb://query?…` deja una consulta escrita. Nunca ejecutan SQL. Funcionan
aunque los agentes estén desactivados. Un `filter=` admite varias condiciones con `AND`, y las listas y textos como en SQL:
`id IN (1, 2)`, `estado = 'baja'`.

«Regenerar clave» pregunta antes, porque desconecta a los agentes que usan la actual.

## Preguntas frecuentes

### ¿Cómo conecto Claude o Cursor a mi base de datos?

Activa «Permitir agentes de IA» en Ajustes y pulsa el botón de tu programa. NodiDB escribe la configuración; luego reinicia ese
programa. NodiDB tiene que estar abierta.

### ¿La IA puede borrar o cambiar datos?

No. Solo puede leer, aunque la conexión permita escribir. Si quiere proponer un cambio, deja la consulta escrita y la ejecutas tú.

### ¿La IA ve mis contraseñas?

No. Ve el nombre, el motor y la base de cada conexión, nunca las contraseñas.

### ¿Mis datos salen de mi equipo?

Lo que el agente lee llega al proveedor de esa IA, como todo lo que le escribes. Por eso viene desactivado: comprueba antes si tu
empresa lo permite.

## En el código

Comandos: `get_agent_settings`, `set_agent_settings`, `regenerate_agent_token`, `take_agent_requests`, `list_agent_clients`,
`connect_agent_client`, `disconnect_agent_client`. `utils/agentRouter.ts` decide en qué ventana se abre cada petición.
