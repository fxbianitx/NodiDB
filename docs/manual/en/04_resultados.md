# 04 Results

The grid is used in two places: the editor’s results panel and the data in the [table viewer](05_visor_de_tabla.md). It only
draws the rows you can see.

## Bottom panel (Mod J)

- **Results:** one tab per set of rows, with rows, duration, and “Limited to N rows” if there are more.
- **Messages:** a log of what ran, with the database’s notices. It can be cleared.

## Select

| Action | Result |
|---|---|
| Click and drag | Cells |
| Click or drag on # | Whole rows |
| Mod click on the header | Column |
| Shift click, Shift arrows | Extend the selection |
| Arrows, Home, End, PgUp, PgDn | Move; with Mod, Home and End go to the first and last row |
| Mod A / Esc | All / nothing |

With two or more cells, the status bar shows the count and, if there are numbers, sum, average, minimum, and maximum.

## Copy

- **Mod C** copies with tabs (it pastes into Excel). **Mod Shift C** includes the header.
- **Context menu:** copy as CSV, JSON, Markdown, or INSERT, and copy column names.

## Columns and filters

- Clicking the header sorts; its menu (button or right click) lets you sort, hide, copy the name, and filter by that column.
- Drag the edge to change the width; double-click fits it to the content. “Columns” shows or hides them.
- **Filter by this value / Exclude this value** from a cell. With NULL: “Is NULL” and “Is not NULL”.
- In the editor, sorting and filters act on the rows already loaded. In the table viewer, the server does it.
- Headers: a key for the primary key, a link for foreign keys (table viewer only), and a padlock for columns with a password-like name. The padlock
  **is only a warning: it doesn’t hide the value**.

## Cell viewer

Double click or Enter (if the cell can’t be edited), or “View value”. It shows the full text, JSON as a tree, and a copy button.
Huge texts are clipped on screen but copied in full.

When a result’s large texts add up to more than 64 MB, the following ones arrive already clipped (they end in “… [clipped: 2.0 MB
in total]”), so memory doesn’t run out. To see them whole, filter for that row or export.

## Export to a file

CSV, TSV, JSON, SQL (INSERT), Markdown, or Excel (`.xlsx`).

- Binary values are exported whole: `0x…`, or the engine’s own literal in SQL. In Excel, if they don’t fit in a cell, only their size.
- In JSON, if two columns have the same name, the second becomes `name_2`.
- SQL is written with the source engine’s literals (arrays, `bit`, JSON…) and can be loaded back into it.
- The INSERT carries the table name only if the query reads from one table; otherwise, a generic name.
- If it fails or is canceled, the file that was already there stays as it was.

- It exports **every** row, not just the loaded ones: it runs the query again in read-only mode.
- It shows progress and can be canceled; if it fails, it deletes the unfinished file.
- Excel continues on another sheet after 1,048,576 rows and allows 16,384 columns.

## Frequently asked questions

### How do I export to Excel?

Click “Export” and choose Excel (`.xlsx`). It includes every row of the query, not just the ones you see.

### How do I move data to another database?

Export as SQL: it creates a file of `INSERT` statements you can run in another database of the same engine.

### Why does Excel change my data when I paste it?

Excel converts what you paste: `00123` becomes `123`. Export to `.xlsx` to keep it as is.
