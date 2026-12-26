# Agentes de IA y enlaces `nodidb://`

NodiDB puede trabajar con agentes de IA (Claude, Cursor, Copilot…) por **MCP** (Model Context Protocol).
El agente ve tus conexiones guardadas, consulta en **solo lectura** y te abre tablas o consultas en la app.

## Activarlo

Ajustes → **Agentes de IA** → «Permitir agentes de IA». NodiDB abre un servidor solo en este equipo
(`http://127.0.0.1:47615/mcp`) protegido con una clave. La sección muestra la configuración lista para copiar.
NodiDB tiene que estar abierta mientras el agente la usa.

En «Conectar con tus IAs» hay un botón por cada IA instalada (Claude Code, Claude Desktop, Cursor y VS Code):
añade la entrada `nodidb` a su configuración sin tocar el resto (antes guarda una copia `*.nodidb.bak`) y se puede
desconectar igual. Si regeneras la clave o cambias el puerto, las IAs conectadas se actualizan solas. Después:
sesión nueva en Claude Code, reiniciar Claude Desktop o recargar Cursor / VS Code.

**Claude Code dentro de WSL (Windows):** WSL tiene su propia red, así que `127.0.0.1` de WSL no llega a NodiDB.
El botón «Claude Code (WSL)» escribe en el `~/.claude.json` de la distribución en marcha (hay que tener la terminal
de WSL abierta) una entrada que lanza el puente de Windows (`/mnt/c/…/nodidb.exe mcp`). Requiere que WSL pueda
ejecutar programas de Windows: si `cmd.exe /c ver` da `Exec format error` (pasa con `systemd=true` y QEMU),
se repara con `echo ':WSLInterop:M::MZ::/init:PF' | sudo tee /etc/binfmt.d/WSLInterop.conf` y reiniciando WSL.

Configuración manual (otras IAs):

| Cliente | Cómo |
|---|---|
| Claude Code | `claude mcp add --transport http nodidb http://127.0.0.1:47615/mcp --header "Authorization: Bearer <clave>"` |
| Claude Desktop | En `claude_desktop_config.json`: `{ "mcpServers": { "nodidb": { "command": "<ruta a nodidb>", "args": ["mcp"] } } }`. El puente `nodidb mcp` lee la clave él solo. |
| Claude Code en WSL | `claude mcp add nodidb -- /mnt/c/<ruta a nodidb.exe> mcp` (el puente; ver arriba). |
| Cursor, VS Code y otros | Servidor HTTP con `url` y la cabecera `Authorization: Bearer <clave>`. |

## Qué puede hacer el agente

| Herramienta | Qué hace |
|---|---|
| `list_connections` | Conexiones guardadas: nombre, motor, entorno, base y si es de solo lectura. Nunca contraseñas. |
| `list_databases`, `list_tables`, `describe_table` | Bases, tablas (con filas estimadas) y estructura: columnas, índices y relaciones. |
| `query` | Una sola sentencia de lectura en una transacción de solo lectura; hasta 1000 filas. Las escrituras fallan, también si el SQL intenta salir de la transacción (`COMMIT; DELETE …`). Para producción, conecta con un usuario que solo tenga `SELECT`. En producción y preproducción se rechaza si el plan estima demasiadas filas sin índice (umbral en Ajustes). |
| `open_table` | Abre la tabla en NodiDB filtrada: `filters` (columna + operador + valor, como parámetros) y/o `where`, una condición SQL libre para cálculos, funciones u OR («id par» → `id % 2 = 0`). `where` se prueba antes en solo lectura, sin `;` ni comentarios, y se ve en el filtro SQL del visor. |
| `open_query` | Deja una consulta escrita en el editor **sin ejecutarla**: la ejecutas tú, con las confirmaciones del modo producción seguro. |

Ejemplo: «ábreme NodiDB con la tabla usuarios de Tienda y filtra los activos de más de 18 años» → el agente llama a
`open_table` con `connection: "Tienda"`, `table: "usuarios"` y dos filtros, y NodiDB abre la pestaña (conectando si
hace falta; si la conexión está en otra ventana, se abre allí).

## Enlaces `nodidb://`

Abren una tabla filtrada o una consulta sin ejecutarla, desde un script, un documento o un mensaje.

- `nodidb://open?connection=Tienda&schema=public&table=usuarios&filter=activo%20%3D%20true&filter=edad%20%3E%3D%2018`
- `nodidb://query?connection=Tienda&sql=SELECT%20*%20FROM%20pedidos`

`connection` es el nombre o el id. `filter` se repite y se escribe «columna operador valor»: `edad >= 18`,
`nombre LIKE %ana%`, `id IN 1,2,3`, `baja IS NULL`, `fecha BETWEEN 2024-01-01 AND 2024-12-31`. También como en SQL: `id IN (1, 2)`, `estado = 'baja'` y varias condiciones con
`AND` en un mismo `filter`. Si falta `schema`
se usa el del motor por defecto. Un enlace nunca ejecuta SQL libre (no admite `where`, solo los agentes).
