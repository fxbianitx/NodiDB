# 14 Database messages

Every error, warning, and notice uses the same card:

- **What happened, why, and what to do**, in plain language, for the most common errors.
- **The server’s original message**, which is never translated, with its code, detail, hint, table, column, constraint, and line,
  when it provides them.
- **A copy button**, to ask for help: it carries the message, the code, the engine, and the NodiDB version, without the query or
  any connection data.

There’s a catalog of explanations for PostgreSQL (also CockroachDB), MySQL (also MariaDB and TiDB), SQL Server, and SQLite (also
libSQL). In ClickHouse, DuckDB, and Firebird you see the original message with a general explanation.

Notices that aren’t errors (`RAISE NOTICE`, `SHOW WARNINGS`, `PRINT`…) appear with the result.

## Frequently asked questions

### Why isn’t the error in my language?

The explanation is, but the server’s original message is never translated: that way you can search for it as is.

### What do I do if I don’t understand an error?

Click the copy button and paste it wherever you ask for help. It doesn’t include your query or connection data.
