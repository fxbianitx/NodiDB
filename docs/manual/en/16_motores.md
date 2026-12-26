# 16 Engines

| Engine | Port | Query and export | Edit rows | Heavy query warning | Functions in the tree | SSH tunnel |
|---|---|:---:|:---:|:---:|:---:|:---:|
| PostgreSQL ¹ | 5432 | Yes | Yes | Yes | Yes | Yes |
| CockroachDB | 26257 | Yes | Yes | Yes | Yes | Yes |
| MySQL, MariaDB | 3306 | Yes | Yes | Yes | Yes | Yes |
| TiDB | 4000 | Yes | Yes | Yes | Yes | Yes |
| SQL Server | 1433 | Yes | Yes | No | Yes | Yes |
| SQLite | file | Yes | Yes | No | No | No |
| ClickHouse | 8123 | Yes | No | No | Yes | Yes |
| DuckDB | file | Yes | No | No | Yes | No |
| Firebird | 3050 | Yes | No | No | Yes | Yes |
| libSQL / Turso | URL | Yes | No | No | No | No |

¹ Tested with versions 14, 16, and 17.

If the server cuts the connection (a restart, the network), they all recover on their own.

In all of them: explorer, table viewer, ER diagram, cancel, read-only, and AI agents.

**Coming soon, with no driver:** Oracle, Snowflake, BigQuery, and Redshift.

## Ways to sign in that work

| Engine | Methods |
|---|---|
| PostgreSQL | Username and password, `.pgpass` file |
| CockroachDB | Username and password, client certificate ² |
| TiDB, Firebird | Username and password |
| MySQL | Username and password, LDAP / PAM in cleartext |
| MariaDB | Username and password, Unix socket, ed25519 |
| SQL Server | Username and password; Windows (NTLM), only in the Windows app |
| ClickHouse | Username and password, JWT token |
| libSQL / Turso | Token, or no authentication |
| SQLite, DuckDB | No authentication |

² Tested with PostgreSQL, which uses the same driver, not with a CockroachDB. It accepts the keys `cockroach cert` creates.

AWS IAM, Entra ID (Azure), Kerberos, and SQLCipher show as “Coming soon”.

## How “Read-only” is enforced

| Engine | Who prevents it |
|---|---|
| PostgreSQL, CockroachDB | The server: each statement runs in its own `READ ONLY` transaction |
| MySQL, MariaDB, TiDB | The server: `READ ONLY` session and transaction |
| SQLite | The file is opened for reading only |
| DuckDB | It’s opened as `READ_ONLY`, with no access to other files |
| ClickHouse | The server, with `readonly=1` |
| Firebird | The server, with a read-only transaction; NodiDB also stops sequences |
| libSQL | SQLite analyzes each statement before running it; it’s rejected if it writes |
| SQL Server | **NodiDB**, which rejects anything that writes, plus a transaction that is rolled back. It has no mode of its own |

For production, a database user that can only read is always the better choice, especially in SQL Server.

## Frequently asked questions

### Does it work with Supabase, Neon, or Amazon RDS?

Yes: they are PostgreSQL or MySQL. Create a connection for that engine with the details they give you.

### Does it work with Azure SQL?

With a username and password, yes, as SQL Server. With Entra ID, not yet.

### Can I open a `.db` or `.sqlite` file?

Yes: create a SQLite connection and choose the file.

### How do I connect to `SERVER\SQLEXPRESS`?

Put `SERVER` in the host and `SQLEXPRESS` in “Named instance”. NodiDB asks the SQL Server Browser service for the port, so it has to
be running with UDP port 1434 open.
