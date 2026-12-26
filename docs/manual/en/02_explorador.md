# 02 Explorer

The sidebar tree (Mod 1): schema › Tables, Views, and Functions › columns. Each level loads when you open it.

- **Database selector**, in engines that have several. The chosen database is the one queries use.
- **Buttons:** Refresh, Collapse all, and Filter.
- **Filter tables** searches by name in every schema of the database, ignoring case and accents; it loads any that are missing.
- Each table shows its estimated rows. On hover: schema, rows, size, and comment, when the engine provides them.
- Columns show their type and whether they are a primary or foreign key.

## Mouse and keyboard

| Action | What it does |
|---|---|
| Click Tables, Views, or Functions | Opens or closes the folder |
| Double-click a table or view | Opens its data |
| ↑ ↓ Home End | Move the selection |
| → ← | Open and close a level |
| Enter | Open the table, or expand the level |

## Context menu

- **Table or view:** Open data · View structure · View DDL · New SELECT query · View ER diagram · Copy name · Copy full name ·
  Refresh.
- **Schema:** View schema ER diagram · Refresh.
- **Column or function:** Copy name.

“New SELECT query” writes a query for the first 100 rows in the engine’s syntax (`LIMIT`, `TOP`, or `FIRST`), without running it.
Names are quoted the way each engine does when they need it (`"Fiscal year"`, `` `order` ``, `[User]`).

## Frequently asked questions

### How do I find a table?

With “Filter” in the explorer, or with Mod K, typing `@` and part of the name.

### Why isn’t the row count exact?

Because it’s the server’s estimate: counting them all every time would be slow. If you just filled the table, it may show 0 until
the server updates its statistics.

### Where are PostgreSQL partitions?

Inside their table: only the main one is listed, with the total rows and size. Their names are in the DDL tab.
