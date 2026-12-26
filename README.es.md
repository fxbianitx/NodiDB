<div align="center">

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/marca/logo/E-cilindro-n/nodidb-logo-horizontal-fondo-oscuro.svg">
  <img src="docs/marca/logo/E-cilindro-n/nodidb-logo-horizontal-fondo-claro.svg" alt="NodiDB" width="360">
</picture>

<h3>El cliente SQL que cuida tu producción.</h3>

Gratis y de código abierto. Conéctate a tu base de datos, explórala, ejecuta SQL, edita filas y dibuja su diagrama,<br>desde una app de escritorio ligera para macOS, Windows y Linux.

[![versión](https://img.shields.io/github/v/release/fxbianitx/nodidb-releases?label=versión&color=e5383b&style=flat-square)](https://github.com/fxbianitx/nodidb-releases/releases/latest)
![Plataformas](https://img.shields.io/badge/macOS_·_Windows_·_Linux-333?style=flat-square)
[![GPL-3.0](https://img.shields.io/badge/GPL--3.0-333?style=flat-square)](LICENSE)
![Rust + Tauri](https://img.shields.io/badge/Rust_+_Tauri-333?style=flat-square&logo=rust&logoColor=white)

**[Descargar](https://github.com/fxbianitx/nodidb-releases/releases/latest)** · [Manual](docs/manual/) · [Novedades](CHANGELOG.md) · [Informar de un problema](https://github.com/fxbianitx/NodiDB/issues) · [English](README.md)

</div>

![NodiDB: explorador de tablas, editor SQL con una consulta y sus resultados en una conexión de producción](docs/imagenes/consulta.png)

## Por qué NodiDB

<table>
<tr><td width="260">🔒&nbsp; <b>Solo lectura por defecto</b></td><td>Las conexiones nuevas no pueden escribir hasta que tú lo digas. El candado se aplica en la conexión, no solo en la interfaz.</td></tr>
<tr><td width="260">🚨&nbsp; <b>Sabes cuándo es producción</b></td><td>Se pinta de rojo, y cada escritura pregunta antes. Un <code>DELETE</code> sin <code>WHERE</code> pregunta en cualquier conexión.</td></tr>
<tr><td width="260">🤖&nbsp; <b>Tu IA lee, nunca escribe</b></td><td>Un servidor <a href="https://modelcontextprotocol.io">MCP</a> local para Claude, Cursor o VS Code. Nunca ve una contraseña.</td></tr>
<tr><td width="260">🪶&nbsp; <b>Ligero</b></td><td>Rust y Tauri en lugar de un navegador entero: unos 50 MB instalado.</td></tr>
<tr><td width="260">🏠&nbsp; <b>Todo se queda contigo</b></td><td>Sin cuenta y sin servidor nuestro. Las contraseñas viven en el llavero del sistema.</td></tr>
</table>

## Por dentro

<table>
<tr>
<td width="50%" valign="top">

<img src="docs/imagenes/tabla.png" alt="Visor de tabla con filtros y claves foráneas">

**Mira y edita tablas**<br>Filtros, páginas y claves foráneas que se pueden seguir. Los cambios se guardan en una transacción: todos o ninguno.

</td>
<td width="50%" valign="top">

<img src="docs/imagenes/diagrama.png" alt="Diagrama ER de una tienda">

**Diagramas ER que se dibujan solos**<br>A partir de las claves foráneas que ya tienes. Se exportan a PNG, SVG, Mermaid, DBML o SQL.

</td>
</tr>
<tr>
<td width="50%" valign="top">

<img src="docs/imagenes/paleta.png" alt="Paleta de comandos buscando una tabla">

**Llega a todo desde el teclado**<br>Tablas, consultas guardadas, conexiones y acciones con ⌘K o Ctrl K.

</td>
<td width="50%" valign="top">

<img src="docs/imagenes/exportar.png" alt="Menú de exportar con seis formatos">

**Exporta todo**<br>Resultados completos a CSV, Excel, JSON, SQL, TSV o Markdown, sin cargarlos en memoria.

</td>
</tr>
</table>

Y además: autocompletado, formato, historial, consultas guardadas, túnel SSH y SSL, errores explicados en lenguaje claro, 15 temas de
color y toda la interfaz en español e inglés. En el [manual](docs/manual/) está todo, incluido
[lo que no hace](docs/manual/18_limites_conocidos.md).

## Bases de datos

| Base de datos | Explorar y consultar | Editar filas |
|---|:---:|:---:|
| **PostgreSQL** · Supabase, Neon, Amazon RDS | ✅ | ✅ |
| **MySQL** · **MariaDB** · **TiDB** | ✅ | ✅ |
| **SQL Server** · Azure SQL | ✅ | ✅ |
| **SQLite** | ✅ | ✅ |
| **CockroachDB** | ✅ | ✅ |
| **ClickHouse** · **DuckDB** · **Firebird** · **libSQL / Turso** | ✅ | Todavía no |

## Instalar

Descárgalo de la **[última versión](https://github.com/fxbianitx/nodidb-releases/releases/latest)**:

| Sistema | Archivo | La primera vez |
|---|---|---|
| **macOS** | `.dmg` (`aarch64` para chip Apple, `x64` para Intel) | Ajustes del Sistema › Privacidad y seguridad › Abrir igualmente |
| **Windows** | `.exe` o `.msi` | Más información › Ejecutar de todas formas |
| **Linux** | `.deb`, `.rpm` o `.AppImage` | |

El aviso sale porque los instaladores aún no están firmados con un certificado de Apple o de Microsoft. Después, NodiDB te avisa
cuando hay una versión nueva y la instala si aceptas. Cada actualización va firmada.

<details>
<summary><b>Compilarlo tú</b></summary>

<br>

Necesitas [Rust](https://rustup.rs) estable, Node.js 22 y pnpm 10. En macOS, además, las Xcode Command Line Tools
(`xcode-select --install`). En Debian o Ubuntu:

```bash
sudo apt-get install -y libwebkit2gtk-4.1-dev libgtk-3-dev librsvg2-dev libayatana-appindicator3-dev libssl-dev libdbus-1-dev pkg-config
```

Y después:

```bash
git clone https://github.com/fxbianitx/NodiDB.git
cd NodiDB/frontend
pnpm install
pnpm tauri dev
```

La primera compilación tarda bastante, porque incluye DuckDB. `pnpm dev` abre solo la interfaz en el navegador, con datos de ejemplo
y sin Rust.

**Tests**

```bash
cd frontend && pnpm typecheck && pnpm lint && pnpm test
```

```bash
cd backend && cargo test
```

Los tests contra bases de datos reales usan Docker: ver [backend/README.md](backend/README.md).

</details>

## Cómo está organizado

```
NodiDB/
├── frontend/   Lo que se ve: React 19, TypeScript, Tailwind, Monaco
├── backend/    El motor: Rust y Tauri 2 (drivers, llavero, SSH, servidor MCP)
├── docs/       Manual (español e inglés) y arquitectura
└── docker/     Bases de datos de prueba
```

La documentación y los comentarios están en español; los identificadores, en inglés.

## Contribuir

Los avisos de errores y las ideas son bienvenidos en los [issues](https://github.com/fxbianitx/NodiDB/issues), en español o en inglés. Si es un error, cuéntanos tu
sistema, la base de datos y su versión, y los pasos para verlo. Antes de un cambio grande, abre un issue para ponernos de acuerdo.
Las reglas del código están en [AGENTS.md](AGENTS.md).

**¿Has encontrado un problema de seguridad?** No abras un issue público: usa
[Report a vulnerability](https://github.com/fxbianitx/NodiDB/security/advisories/new).

## Créditos

<table>
<tr>
<td align="center" width="180">
<a href="https://github.com/fxbianitx"><img src="https://avatars.githubusercontent.com/u/170445948?v=4&s=160" width="96" alt="Jr. Fxx"><br><b>Jr. Fxx</b></a><br><sub>@fxbianitx</sub>
</td>
<td>

**Creado, diseñado y mantenido por [Jr. Fxx](https://github.com/fxbianitx).**

Si NodiDB te resulta útil, una ⭐ ayuda a que otras personas lo encuentren.

</td>
</tr>
</table>

Se apoya en el trabajo de muchos proyectos de código abierto, entre ellos [Tauri](https://tauri.app), [React](https://react.dev),
[Monaco Editor](https://microsoft.github.io/monaco-editor/), [TanStack](https://tanstack.com),
[React Flow](https://reactflow.dev) y [ELK](https://eclipse.dev/elk/).

## Licencia

© 2026 Jr. Fxx. NodiDB es software libre bajo la [GNU General Public License v3.0 o posterior](LICENSE). Puedes usarlo, estudiarlo,
modificarlo y compartirlo; si distribuyes una versión modificada, también tiene que ser GPL, con su código fuente disponible.
