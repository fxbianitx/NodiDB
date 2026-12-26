# What's new

English version of `CHANGELOG.md`, for the website (`/en/changelog`). Same versions and the same number of items: the
website's build fails if one is missing.

## [Unreleased]

- Canceling a query always stops it: if the order arrived right between two steps, it could run to the end, mostly in SQLite and
  DuckDB. Now it’s repeated until the query stops.

## [0.2.0] - 2026-12-25

- SQL Server: browse, run `GO` scripts, cancel, read-only, export, and edit rows.
- Table editing: add and delete rows, and save several rows at once (all or nothing, in one transaction).
- Editors by data type: checkbox for booleans, calendar for dates, a large editor for JSON, and a list of values for
  foreign keys.
- “Read-only” can be changed from the status bar and applies right away, without disconnecting.
- Redesigned Structure tab: columns and indexes in a single table.
- Data: icons and color for primary and foreign keys in the headers, row numbers that follow the page, and lines
  between columns.
- Warning when closing with unsaved changes.
- Security: read-only mode can no longer be removed from the SQL itself (`COMMIT`, `BEGIN READ WRITE`,
  `SET … READ WRITE`, or several statements together) in PostgreSQL and MySQL, and exporting or querying from an AI
  agent never writes, in any engine.
- Security: the table viewer only reads, on read-write connections too. A free-form SQL filter (typed by the user or
  sent by an AI agent when opening a table) can no longer write in PostgreSQL, MySQL, or SQL Server, not even by calling
  functions or slipping in another statement.
- Security: in SQL Server, “Read-only” also rejects procedures without `EXEC`, `COMMIT`, and attempts to hide a write.
- AI agents: connect Claude Code inside WSL (Windows) in one click, through NodiDB's bridge.
- New engines: ClickHouse (over its HTTP interface), DuckDB, CockroachDB, Firebird, and libSQL / Turso, all with
  read-only mode and AI agents. CockroachDB supports row editing; ClickHouse, DuckDB, Firebird, and libSQL are
  query-only for now.
- TiDB with its own connection: port 4000 by default and read-only applied to every query.
- 15 color themes for the whole app (interface, SQL editor, results, and ER diagram), including Dracula, Nord, Tokyo
  Night, and GitHub Light. With “System” you choose one for light mode and another for dark.
- NodiDB in English: the whole interface, error messages, the tools for AI agents, and the macOS menu. Settings ›
  Appearance lets you choose System, Español, or English, and it applies right away without restarting.
- macOS menu in Spanish (it was always in English before).
- Security: updated the third-party components with known advisories, including SQLite.
- “Explain plan” works in SQL Server, and shows a readable plan in SQLite and libSQL.
- CockroachDB: sign in with a client certificate, and the “Cluster (Cloud)” field is now used.
- A connection's query timeout takes priority over the one in Settings; leave it empty to use the one in Settings.
- Transactions: if a script ends with a `BEGIN` and no `COMMIT`, it is rolled back and you are told, the same in every
  engine. In PostgreSQL, a query inside the transaction no longer commits it.
- PostgreSQL and CockroachDB: `char(n)` columns are saved in full, and `bit(n)` columns can be viewed and edited.
- macOS: “Quit” (⌘Q) warns you if there are unsaved rows.
- macOS: the ER diagram no longer closes the window with hundreds of tables.
- If NodiDB's data file is damaged, the app explains it and lets you start over without deleting it.
- PostgreSQL: ranges and `infinity` dates can be viewed and edited, and the DDL includes sequences and partitions.
- Very large numbers inside JSON, `real` values and fractions of a second are shown exactly. In SQL Server, so are `money`
  amounts in the table viewer.
- Export: binary values are written in full, repeated columns are no longer lost in JSON and, if something fails, the file
  that already existed is kept.
- The queries NodiDB writes, autocomplete and exports quote the names that need it, the way each engine does.
- SQL Server: `PRINT` messages and notices are shown with the result.
- Results with huge texts no longer use up the memory. Past 64 MB, the following ones are shown clipped.
- Firebird reconnects on its own if the server restarts, and CockroachDB warns about heavy queries.
- MySQL and TiDB: a query with `SLEEP` cut off by the time limit no longer looks successful.
- Connections: leaving a form without saving asks first, “Change engine” keeps what you typed and a field can be set back to
  its previous value.
- Fixes: the palette puts first what best matches what you type, the JSON editor opens with the cursor and ⌘ Enter applies,
  renaming lets you type right away and opening a table with a filter starts on the first page.
- Search tables, connections, and commands without worrying about accents: `ano` finds `Año fiscal`.
- `nodidb://` links: a filter accepts `id IN (1, 2)` and several conditions joined with `AND`.
- ER diagram: a foreign key with several columns is a single line, and exports correctly to SQL, DBML, and Mermaid.
- More fixes: numbers use the same format across the app, right-click on the header, a notice when a schema has no tables,
  a short message when formatting incomplete SQL, instant “Read-only” in MySQL while a query is running, and canceling can
  no longer stop the next query.
- Connections that hold up: after your computer sleeps, the network changes, or the server restarts, the next query
  reconnects on its own in every engine, over an SSH tunnel too.
- SQL Server: you can now connect to a named instance (`SQLEXPRESS`).
- Saved queries: if one changed in another window, you are asked before overwriting it, and the other windows are updated.
- Errors: a button to copy them and ask for help, and an explanation when a table no longer exists.
- macOS: save dialogs now use the system language.
- Other fixes: ⌘K (Ctrl K) opens the palette from the editor too, empty folders are kept, moving a connection while its form
  is open is no longer undone, you can connect with a full disk, and the heavy query warning works in TiDB.
- PostgreSQL: composite types, MAC addresses, geometry, `hstore` and others that showed no value are now displayed and exported;
  system tables with permissions can be opened, and partitioned tables report their rows and size.
- Export to SQL and “Copy as INSERT”: the result can be loaded back with SQL Server `bit` columns, PostgreSQL arrays, ClickHouse
  arrays, maps and tuples, and plain text inside JSON too.
- Less load on the server when viewing tables: the total is counted separately, up to 200,000 rows and 3 seconds (with “Count all”
  for the rest), and changing the filter or closing the tab stops the previous query on the server.
- Window zoom with Ctrl or Cmd + and −, and Ctrl or Cmd 0 to go back to the normal size.

## [0.1.2] - 2026-12-06

- Row editing with the server's real permissions and a floating Save button.
- AI agents: connect Claude Code, Claude Desktop, Cursor, and VS Code in one click; `open_table` accepts a free-form SQL
  condition.

## [0.1.1] - 2026-12-06

- AI agents: local read-only MCP server and `nodidb://` links.

## [0.1.0] - 2026-12-05

- First version: PostgreSQL, MySQL/MariaDB/TiDB, and SQLite, SSH tunnel, safe production mode, and exporting full
  results.
