<div align="center">

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/marca/logo/E-cilindro-n/nodidb-logo-horizontal-fondo-oscuro.svg">
  <img src="docs/marca/logo/E-cilindro-n/nodidb-logo-horizontal-fondo-claro.svg" alt="NodiDB" width="360">
</picture>

<h3>The SQL client that’s careful with production.</h3>

Free and open source. Connect to your database, explore it, run SQL, edit rows, and draw its diagram,<br>all from a light desktop app for macOS, Windows, and Linux.

[![version](https://img.shields.io/github/v/release/fxbianitx/nodidb-releases?label=version&color=e5383b&style=flat-square)](https://github.com/fxbianitx/nodidb-releases/releases/latest)
![Platforms](https://img.shields.io/badge/macOS_·_Windows_·_Linux-333?style=flat-square)
[![GPL-3.0](https://img.shields.io/badge/GPL--3.0-333?style=flat-square)](LICENSE)
![Rust + Tauri](https://img.shields.io/badge/Rust_+_Tauri-333?style=flat-square&logo=rust&logoColor=white)

**[Download](https://github.com/fxbianitx/nodidb-releases/releases/latest)** · [Manual](docs/manual/en/) · [What’s new](CHANGELOG.en.md) · [Report a problem](https://github.com/fxbianitx/NodiDB/issues) · [Español](README.es.md)

</div>

![NodiDB: table explorer, SQL editor with a query, and its results on a production connection](docs/imagenes/consulta-en.png)

## Why NodiDB

<table>
<tr><td width="260">🔒&nbsp; <b>Read-only by default</b></td><td>New connections can’t write until you say so. The lock is enforced on the connection, not just in the interface.</td></tr>
<tr><td width="260">🚨&nbsp; <b>You know when it’s production</b></td><td>It’s painted red, and every write asks first. A <code>DELETE</code> without <code>WHERE</code> asks first on any connection.</td></tr>
<tr><td width="260">🤖&nbsp; <b>Your AI reads, never writes</b></td><td>A local <a href="https://modelcontextprotocol.io">MCP</a> server for Claude, Cursor, or VS Code. It never sees a password.</td></tr>
<tr><td width="260">🪶&nbsp; <b>Light</b></td><td>Rust and Tauri instead of a whole browser: about 50 MB installed.</td></tr>
<tr><td width="260">🏠&nbsp; <b>Everything stays with you</b></td><td>No account and no server of ours. Passwords live in your system keychain.</td></tr>
</table>

## A look inside

<table>
<tr>
<td width="50%" valign="top">

<img src="docs/imagenes/tabla-en.png" alt="Table viewer with filters and foreign keys">

**Browse and edit tables**<br>Filters, paging, and foreign keys you can follow. Edits are saved in one transaction, or not at all.

</td>
<td width="50%" valign="top">

<img src="docs/imagenes/diagrama-en.png" alt="ER diagram of a store database">

**ER diagrams that draw themselves**<br>From the foreign keys you already have. Export to PNG, SVG, Mermaid, DBML, or SQL.

</td>
</tr>
<tr>
<td width="50%" valign="top">

<img src="docs/imagenes/paleta-en.png" alt="Command palette searching for a table">

**Get anywhere from the keyboard**<br>Tables, saved queries, connections, and actions with ⌘K or Ctrl K.

</td>
<td width="50%" valign="top">

<img src="docs/imagenes/exportar-en.png" alt="Export menu with six formats">

**Export everything**<br>Full results to CSV, Excel, JSON, SQL, TSV, or Markdown, without loading them in memory.

</td>
</tr>
</table>

And also: autocomplete, formatting, query history, saved queries, SSH tunnel and SSL, errors explained in plain language, 15 color
themes, and the whole interface in English and Spanish. The [manual](docs/manual/en/) covers it all, including
[what it doesn’t do](docs/manual/en/18_limites_conocidos.md).

## Databases

| Database | Explore and query | Edit rows |
|---|:---:|:---:|
| **PostgreSQL** · Supabase, Neon, Amazon RDS | ✅ | ✅ |
| **MySQL** · **MariaDB** · **TiDB** | ✅ | ✅ |
| **SQL Server** · Azure SQL | ✅ | ✅ |
| **SQLite** | ✅ | ✅ |
| **CockroachDB** | ✅ | ✅ |
| **ClickHouse** · **DuckDB** · **Firebird** · **libSQL / Turso** | ✅ | Not yet |

## Install

Download it from the **[latest release](https://github.com/fxbianitx/nodidb-releases/releases/latest)**:

| System | File | The first time |
|---|---|---|
| **macOS** | `.dmg` (`aarch64` for Apple silicon, `x64` for Intel) | System Settings › Privacy & Security › Open Anyway |
| **Windows** | `.exe` or `.msi` | More info › Run anyway |
| **Linux** | `.deb`, `.rpm`, or `.AppImage` | |

The warning appears because the installers aren’t signed with an Apple or Microsoft certificate yet. After that, NodiDB tells you
when there’s a new version and installs it if you say yes. Every update is signed.

<details>
<summary><b>Build it yourself</b></summary>

<br>

You need stable [Rust](https://rustup.rs), Node.js 22, and pnpm 10. On macOS, also the Xcode Command Line Tools
(`xcode-select --install`). On Debian or Ubuntu:

```bash
sudo apt-get install -y libwebkit2gtk-4.1-dev libgtk-3-dev librsvg2-dev libayatana-appindicator3-dev libssl-dev libdbus-1-dev pkg-config
```

Then:

```bash
git clone https://github.com/fxbianitx/NodiDB.git
cd NodiDB/frontend
pnpm install
pnpm tauri dev
```

The first build takes a while, because it compiles DuckDB. `pnpm dev` opens only the interface in the browser, with sample data and
no Rust.

**Tests**

```bash
cd frontend && pnpm typecheck && pnpm lint && pnpm test
```

```bash
cd backend && cargo test
```

The tests against real databases use Docker: see [backend/README.md](backend/README.md).

</details>

## How it’s organized

```
NodiDB/
├── frontend/   What you see: React 19, TypeScript, Tailwind, Monaco
├── backend/    The engine: Rust and Tauri 2 (drivers, keychain, SSH, MCP server)
├── docs/       Manual (English and Spanish) and architecture
└── docker/     Test databases
```

Documentation and comments are in Spanish; identifiers, in English.

## Contributing

Bug reports and ideas are welcome in the [issues](https://github.com/fxbianitx/NodiDB/issues), in English or Spanish. For a bug, tell us your system, the database
and its version, and the steps to see it. Before a large change, open an issue so we can agree on it. The code’s rules are in
[AGENTS.md](AGENTS.md).

**Found a security problem?** Don’t open a public issue: use [Report a vulnerability](https://github.com/fxbianitx/NodiDB/security/advisories/new).

## Credits

<table>
<tr>
<td align="center" width="180">
<a href="https://github.com/fxbianitx"><img src="https://avatars.githubusercontent.com/u/170445948?v=4&s=160" width="96" alt="Jr. Fxx"><br><b>Jr. Fxx</b></a><br><sub>@fxbianitx</sub>
</td>
<td>

**Created, designed, and maintained by [Jr. Fxx](https://github.com/fxbianitx).**

If NodiDB is useful to you, a ⭐ helps other people find it.

</td>
</tr>
</table>

Built on the work of many open-source projects, among them [Tauri](https://tauri.app), [React](https://react.dev),
[Monaco Editor](https://microsoft.github.io/monaco-editor/), [TanStack](https://tanstack.com),
[React Flow](https://reactflow.dev), and [ELK](https://eclipse.dev/elk/).

## License

© 2026 Jr. Fxx. NodiDB is free software under the [GNU General Public License v3.0 or later](LICENSE). You can use, study, change,
and share it; if you distribute a modified version, it has to be GPL too, with its source code available.
