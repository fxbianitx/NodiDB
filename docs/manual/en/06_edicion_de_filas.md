# 06 Row editing

You edit in the table viewer’s Data section. SQL editor results can’t be edited.

## When it’s possible

Engines: PostgreSQL, MySQL, MariaDB, TiDB, SQL Server, SQLite, and CockroachDB. Besides that:

- the connection must not be “Read-only” and the server must accept writes (not be a replica);
- it must be a table, not a view, with a primary key that isn’t binary or an array;
- the user must have permission. The server is asked, separately for changing, adding, and deleting.

The status bar says whether you can write and why not. Clicking it changes “Read-only” right away.

## What you can do

| Action | How |
|---|---|
| Edit a cell | Double click, Enter, or F2. Tab moves to the next one, Esc cancels |
| Set NULL | Menu › Set to NULL |
| Add a row | “Add row” button or menu |
| Delete rows | Menu or Mod ⌫ on the selection |
| Discard a row | Menu › Discard this row’s changes |
| Save all / Discard all | Floating bar; Mod S saves |

**An editor for each type:** checkbox for booleans, list for fixed values (ENUM, CHECK), calendar with time for dates, a wide
editor for JSON (format and minify, without rounding large numbers; Mod Enter applies), and a list of the other table’s values for foreign keys. Numbers are
validated as you type.

## How it’s saved

- Nothing is written until you click Save. Meanwhile you can see what changed, on other pages too.
- Everything goes in **one transaction**: either all of it is saved, or nothing.
- If someone else changed the row in the meantime, it isn’t overwritten: you’re told.
- A value that arrived clipped because of its size can’t be edited: it’s explained.
- If it fails, the row at fault is marked and your changes are still there.
- In Production, you see the exact statement first and are asked to confirm (it can be turned off in Settings).
- Every save goes into the history. Closing the tab, the window, or the app (⌘Q) with pending changes asks for confirmation.

AI agents can never edit.

## Frequently asked questions

### Why can’t I edit a table?

The status bar tells you. The usual reasons: the connection is “Read-only”, the table has no primary key, it’s a view, your user
doesn’t have permission, or the engine is query-only (ClickHouse, DuckDB, Firebird, and libSQL).

### Can I edit the result of a query?

No. Double-click the table to open it and edit it there, or write an `UPDATE`.

### Is every change saved right away?

No. They pile up until you click Save, and then all of them are saved or none. You can discard them before that.
