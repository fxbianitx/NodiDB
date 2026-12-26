# 05 Table viewer

One tab per table or view, with four sections. At the top: Refresh, Export (in Data), View in diagram, and Open in query.

## Data

- **Pages** of 50, 100 (default), 500, or 1,000 rows. Only the one you see is requested. It opens sorted by the primary key.
- **Total rows:** counted after showing the page, so the page doesn’t wait and the server isn’t loaded:
  - Without filters, from 200,000 rows on, the server’s estimate is used (“~5,000,000”).
  - With filters, it counts up to 200,000 rows and for 3 seconds at most; if there are more, it says “more than 200,000”.
  - “Count all” counts them with no cap and can be canceled. In SQLite and DuckDB, which are local files, only the time limit applies.
- **Whatever is no longer needed also stops on the server:** when you change the filter or page, or close the tab. In libSQL the
  connection is cut, but there’s no guarantee the server stops.
- **Visual filters**, joined with AND: `=`, `≠`, `>`, `<`, `≥`, `≤`, LIKE, ILIKE, IN, NOT IN, IS NULL, IS NOT NULL, and BETWEEN.
- **WHERE by hand**, for what filters don’t cover. It can never write, not even on a connection that can.
- **Show generated SQL:** the exact query, with a copy button.
- **Follow a foreign key:** the cell’s icon opens the referenced table, filtered by that value.
- Everything about the grid is in [Results](04_resultados.md); changing data, in [Row editing](06_edicion_de_filas.md).

## Structure, Relationships, and DDL

- **Structure:** columns (type, nulls, default value, key, comment) and indexes (columns, unique, method).
- **Relationships:** which tables it points to and which reference it; a click opens the other table. Also “View in diagram”.
- **DDL:** the table’s `CREATE`; you can copy it or open it in a query. In PostgreSQL it includes its sequences and partitions, so
  it can run in another database. Custom types (ENUM) aren’t included.

The section, page, sorting, and filters are remembered per table.

## Frequently asked questions

### How do I filter a table?

Choose column, operator, and value above the table. For conditions with `OR` or functions, use “Write the WHERE by hand”.

### Does viewing a huge table load the server?

Not much: only the page you see is requested. Filtering or sorting by a column without an index can make the server scan the whole
table, up to the connection’s timeout.

### How do I see the `CREATE TABLE`?

In the table’s DDL tab.
