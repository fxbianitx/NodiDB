# Novedades

Lo que cambia en cada versión, para el texto de la release. Al publicar `vX.Y.Z`, el flujo de GitHub
(`.github/workflows/release.yml`) toma la sección `## [X.Y.Z]` de este archivo. Antes de subir la etiqueta, cambia
«Sin publicar» por el número de versión (y la fecha si quieres: `## [0.1.3] - 2026-12-10`).

Lo que añadas aquí va también en `CHANGELOG.en.md`, para la web en inglés: su compilación falla si no coinciden.

Si no hay sección para esa versión, usa el mensaje de la etiqueta anotada (`git tag -a v0.1.3 -m "…"`, desde la
segunda línea) y, si tampoco lo hay, la lista de commits desde la versión anterior.

## [Sin publicar]

- Cancelar una consulta la para siempre: si la orden llegaba justo entre dos pasos, podía seguir hasta el final, sobre todo en
  SQLite y DuckDB. Ahora se repite hasta que se detiene.

## [0.2.0] - 2026-12-25

- SQL Server: explorar, ejecutar scripts con `GO`, cancelar, solo lectura, exportar y editar filas.
- Edición de tablas: añadir y borrar filas, y guardar varias filas a la vez (todo o nada, en una transacción).
- Editores según el tipo: casilla para booleanos, calendario para fechas, editor amplio para JSON y lista de
  valores para las claves foráneas.
- «Solo lectura» se cambia desde la barra de estado y se aplica al momento, sin desconectar.
- Pestaña Estructura rediseñada: columnas e índices en una sola tabla.
- Datos: iconos y color de clave primaria y foránea en las cabeceras, numeración de filas según la página y
  líneas entre columnas.
- Aviso al cerrar con cambios sin guardar.
- Seguridad: el modo solo lectura ya no se puede quitar desde el propio SQL (`COMMIT`, `BEGIN READ WRITE`,
  `SET … READ WRITE` o varias sentencias juntas) en PostgreSQL y MySQL, y exportar o consultar desde un agente de IA
  nunca escribe, en ningún motor.
- Seguridad: el visor de tabla solo lee, también en conexiones de lectura y escritura. Un filtro SQL libre (el que
  escribe el usuario o el que manda un agente de IA al abrir una tabla) ya no puede escribir en PostgreSQL, MySQL ni
  SQL Server, tampoco llamando a funciones o colando otra sentencia.
- Seguridad: en SQL Server, «Solo lectura» rechaza también los procedimientos sin `EXEC`, `COMMIT` y los intentos de
  esconder una escritura.
- Agentes de IA: conectar con un clic Claude Code dentro de WSL (Windows), por el puente de NodiDB.
- Motores nuevos: ClickHouse (por su interfaz HTTP), DuckDB, CockroachDB, Firebird y libSQL / Turso, todos con
  solo lectura y agentes de IA. CockroachDB permite editar filas; ClickHouse, DuckDB, Firebird y libSQL, de momento,
  solo consultar.
- TiDB con su propia conexión: puerto 4000 por defecto y solo lectura en cada consulta.
- 15 temas de color para toda la app (interfaz, editor SQL, resultados y diagrama ER), entre ellos Dracula, Nord,
  Tokyo Night y GitHub Claro. Con «Sistema» eliges uno para el modo claro y otro para el oscuro.
- NodiDB en inglés: toda la interfaz, los mensajes de error, las herramientas para agentes de IA y el menú de macOS.
  En Ajustes › Apariencia se elige Sistema, Español o English, y se aplica al momento sin reiniciar. Quien ya usaba
  NodiDB sigue en español; una instalación nueva usa el idioma del sistema (inglés si no es español).
- Menú de macOS en español (antes salía siempre en inglés).
- Seguridad: actualizadas las piezas de terceros con avisos conocidos, entre ellas SQLite.
- «Explicar plan» funciona en SQL Server, y en SQLite y libSQL muestra un plan que se entiende.
- CockroachDB: entrar con certificado de cliente, y el campo «Cluster (Cloud)» ya se usa.
- El tiempo máximo por consulta de una conexión manda sobre el de Ajustes; si lo dejas vacío, se usa el de Ajustes.
- Transacciones: si un script termina con un `BEGIN` sin `COMMIT`, se deshace y se avisa, igual en todos los motores. En
  PostgreSQL, una consulta dentro de la transacción ya no la confirma.
- PostgreSQL y CockroachDB: las columnas `char(n)` se guardan enteras, y las `bit(n)` se ven y se editan.
- macOS: «Salir» (⌘Q) avisa si hay filas sin guardar.
- macOS: el diagrama ER con cientos de tablas ya no cierra la ventana.
- Si el archivo de datos de NodiDB se daña, la app lo explica y permite empezar de cero sin borrarlo.
- PostgreSQL: los rangos y las fechas `infinity` se ven y se editan, y el DDL incluye secuencias y particiones.
- Los números muy grandes dentro de un JSON, los `real` y las fracciones de segundo se ven exactos. En SQL Server, también
  los importes `money` en el visor.
- Exportar: los binarios salen enteros, las columnas repetidas ya no se pierden en JSON y, si algo falla, el archivo que ya
  existía se conserva.
- Las consultas que escribe NodiDB, el autocompletado y las exportaciones ponen comillas a los nombres que las necesitan,
  con las de cada motor.
- SQL Server: los mensajes de `PRINT` y los avisos salen con el resultado.
- Resultados con textos enormes: ya no agotan la memoria. A partir de 64 MB, los siguientes se ven recortados.
- Firebird se reconecta solo si el servidor se reinicia, y CockroachDB avisa de las consultas pesadas.
- MySQL y TiDB: una consulta con `SLEEP` cortada por el tiempo máximo ya no parece correcta.
- Conexiones: salir de un formulario sin guardar pregunta antes, «Cambiar motor» conserva lo escrito y un campo se puede
  devolver a su valor anterior.
- Arreglos: la paleta pone primero lo que más se parece a lo escrito, el editor de JSON se abre con cursor y ⌘ Intro aplica,
  renombrar deja escribir al momento y abrir una tabla con un filtro empieza en la primera página.
- Buscar tablas, conexiones y comandos sin fijarse en los acentos: `ano` encuentra `Año fiscal`.
- Enlaces `nodidb://`: un filtro admite `id IN (1, 2)` y varias condiciones con `AND`.
- Diagrama ER: una clave foránea de varias columnas es una sola línea, y sale bien en SQL, DBML y Mermaid.
- Más arreglos: números con el mismo formato en toda la app, clic derecho en la cabecera, aviso si un esquema no tiene
  tablas, mensaje corto al formatear un SQL incompleto, «Solo lectura» inmediato en MySQL con una consulta en marcha y
  cancelar ya no puede parar la consulta siguiente.
- Conexiones que aguantan: tras suspender el equipo, cambiar de red o reiniciar el servidor, la siguiente consulta se
  reconecta sola en todos los motores, también por túnel SSH.
- SQL Server: ya se puede conectar a una instancia con nombre (`SQLEXPRESS`).
- Consultas guardadas: si se cambió en otra ventana, se pregunta antes de pisarla, y las demás ventanas se ponen al día.
- Errores: botón para copiarlos y pedir ayuda, y explicación también cuando una tabla ya no existe.
- macOS: los diálogos de guardar salen en el idioma del sistema.
- Otros arreglos: ⌘K (Ctrl K) abre la paleta también desde el editor, las carpetas vacías se conservan, mover una conexión
  con su formulario abierto ya no se deshace, se puede conectar con el disco lleno y el aviso de consulta pesada funciona
  en TiDB.
- PostgreSQL: se ven y se exportan los tipos compuestos, las direcciones MAC, la geometría, `hstore` y otros que salían sin su
  valor; se pueden abrir las tablas del sistema con permisos, y las tablas con particiones dicen sus filas y su tamaño.
- Exportar a SQL y «Copiar como INSERT»: el resultado se puede volver a cargar también con columnas `bit` de SQL Server, listas de
  PostgreSQL, listas, mapas y tuplas de ClickHouse, y textos dentro de JSON.
- Menos carga para el servidor al ver tablas: el total se cuenta aparte, hasta 200.000 filas y 3 segundos (con «Contar todas» para
  el resto), y al cambiar de filtro o cerrar la pestaña la consulta anterior se para en el servidor.
- Zoom de la ventana con Ctrl o Cmd + y −, y Ctrl o Cmd 0 para volver al tamaño normal.

## [0.1.2] - 2026-12-06

- Edición de filas con permisos reales del servidor y botón Guardar flotante.
- Agentes de IA: conectar Claude Code, Claude Desktop, Cursor y VS Code con un clic; `open_table` admite una
  condición SQL libre.

## [0.1.1] - 2026-12-06

- Agentes de IA: servidor MCP local de solo lectura y enlaces `nodidb://`.

## [0.1.0] - 2026-12-05

- Primera versión: PostgreSQL, MySQL/MariaDB/TiDB y SQLite, túnel SSH, modo producción seguro y exportación de
  resultados completos.
