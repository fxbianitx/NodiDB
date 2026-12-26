# 03 SQL editor

One tab per query, with the Monaco editor. It uses the window’s connection and the database chosen in the explorer.

## Run

| Action | Shortcut | What it runs |
|---|---|---|
| Run | Mod Enter (also F5 on Windows and Linux) | The selection; if there is none, everything |
| Run current statement | Mod Shift Enter | The statement under the cursor, which is highlighted |
| Run all / Run selection | Menu next to “Run” | What the name says |
| Explain plan | Menu or palette | The plan of the selection or current statement, without running it |
| Cancel | Button, while running | Stops the query on the server too |

- Several statements give one result each. SQL Server scripts with `GO` are supported.
- **Transactions:** `BEGIN … COMMIT` must go in the same run. If the script ends, or fails, with the transaction open, it’s rolled
  back and you’re told. A query inside the transaction sees its changes without committing them.
- **Row limit** per tab: 100, 500, 1,000 (default), 5,000, or the maximum (10,000). “Load more” fetches the next page by running
  the statement again.
- **Timeout:** the connection’s and, if it has none, the one in Settings › Queries (60 s).
- **Explain plan** sends `EXPLAIN …` (in SQLite and libSQL, `EXPLAIN QUERY PLAN …`). In SQL Server, NodiDB turns it into `SHOWPLAN_ALL` (a single batch, no `GO`), also
  when you type it yourself. In Firebird the option doesn’t appear: its driver can’t request the plan.

## Write

- **Autocomplete** for SQL keywords, schemas, tables, and views. After `alias.` or `table.`, the columns; after `schema.`, its
  tables.
- **Format** (Mod Shift F), in the engine’s dialect.
- **Save** (Mod S): the first time it asks for a name; after that it updates the saved query.
- If it fails, the error is underlined on its line and “Go to error” takes the cursor there, when the engine gives the position.

## Warnings before running

| Warning | When | Can it be turned off? |
|---|---|---|
| Read-only block | The connection is read-only and there’s a write. Nothing runs | Only by changing the connection |
| Bulk change | `DELETE` or `UPDATE` without `WHERE`, `TRUNCATE`, `DROP`, or `ALTER TABLE … DROP`, in any environment | Settings › Queries |
| Write to production | Any write in Production | Settings › Queries |
| Heavy query | In Production and Staging, if the plan estimates 1,000,000 rows or more without an index | Settings › Queries, threshold included |

The heavy query warning only works in PostgreSQL, CockroachDB, MySQL, MariaDB, and TiDB, and with a single statement. If the plan
takes more than 3 s or fails, the query runs without a warning.

The editor’s block is a convenience: what prevents writes is described in [Engines](16_motores.md).

## Frequently asked questions

### How do I run only part of the SQL?

Select it and press Mod Enter. For the statement under the cursor, Mod Shift Enter.

### Why do I only see 1,000 rows?

It’s the default limit, so whole tables aren’t loaded. Change it in the tab itself, up to 10,000, and “Load more” brings the next
ones. Exporting includes them all.

### How do I stop a slow query?

With “Cancel”: it stops on the server too. Each query also has a 60-second timeout, which you can change in Settings or in the
connection.

### Why was my transaction rolled back?

Because `COMMIT` has to go in the same run as `BEGIN`. If the script ends with the transaction open, it’s rolled back and you’re
told.
