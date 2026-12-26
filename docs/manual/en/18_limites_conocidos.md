# 18 Known limits

What NodiDB doesn’t do, or does with conditions.

## Limitations

- **macOS, installing and updating:** the installers aren’t signed with an Apple certificate. The first time, open them from
  System Settings › Privacy & Security › Open Anyway. After an update, the system may ask again for permission for each saved
  password. Until you accept, the connection stays at “Connecting”.
- **SQL Server, `money` in the editor:** from 900 billion up, decimals may be lost, because the client can’t do better. You’re
  warned. In the table viewer and its exports it’s exact.
- **Results with more than 64 MB of large texts:** the following ones are clipped. Copying one copies the clipped text; exporting doesn’t clip.
- **CSV in Excel for Windows:** when opened with a double click, accents may look wrong. For Excel, export to `.xlsx`. The CSV
  doesn’t carry the mark Excel expects because it breaks the first column name in other programs.
- **SQLite and libSQL, export to SQL:** in a column with no type, an integer of more than 15 digits comes back as text. So do infinities.
- **JSON `null` in PostgreSQL and MySQL:** it’s shown and exported the same as a `NULL`.
- **Pasting into Excel:** Excel converts what you paste (`00123` becomes `123`, and it rounds to 15 digits). Exporting to `.xlsx` keeps it.
- **PostgreSQL, uncommon extension types** (`cube`…): they show as “(type)”, also when exporting. With `column::text` you can see them.
  `regclass` and similar types show their number, not their name.
- **MySQL, `0000-00-00`:** it’s shown and can be written only if the server allows it (without the `NO_ZERO_DATE` mode).
- **Forced quit:** up to one second of what you last typed in the editor may be lost.

## Doesn’t exist yet

- Following foreign keys from the editor’s results (it works in the table viewer).
- Client certificates in MySQL, MariaDB, TiDB, and ClickHouse.
- Explain plan in Firebird.
- Editing rows in ClickHouse, DuckDB, Firebird, and libSQL.
- Creating or changing tables with forms, importing data, and syncing between computers.
- Favorite tables, query parameters, and SQL snippets.
- Exporting the diagram to PDF, or only the visible part.
- Changing keyboard shortcuts.
- Choosing the separator, encoding, or header when exporting.
- The heavy query warning in SQL Server, SQLite, ClickHouse, DuckDB, Firebird, and libSQL.
