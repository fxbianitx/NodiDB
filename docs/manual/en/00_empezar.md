# 00 Install and get started

NodiDB is a free desktop database client for macOS, Windows, and Linux. Use it to connect to a database, look at its tables, run
SQL, edit rows, and export. It needs no account and has no server of its own: everything is stored on your computer.

## Install

| System | File | The first time |
|---|---|---|
| macOS with Apple silicon | `NodiDB_…_aarch64.dmg` | System Settings › Privacy & Security › Open Anyway |
| macOS with Intel | `NodiDB_…_x64.dmg` | Same as above |
| Windows | `NodiDB_…_x64-setup.exe` or `.msi` | More info › Run anyway |
| Debian and Ubuntu | `NodiDB_…_amd64.deb` | No warning |
| Fedora and openSUSE | `NodiDB-….x86_64.rpm` | No warning |
| Other Linux | `NodiDB_…_amd64.AppImage` | Make it executable |

macOS and Windows show a warning because the installers don’t carry an Apple or Microsoft certificate yet. You don’t need to
install drivers or any other program.

## First connection

1. Click **New connection** and pick the engine: PostgreSQL, MySQL, SQL Server…
2. Paste the connection URL, or fill in server, port, database, user, and password. For SQLite and DuckDB, choose the file.
3. Click **Test connection**: it shows the server version without saving anything.
4. Save and connect. The connection starts as **Read-only**: you can look around with no risk of changing anything.

## First query

1. In the explorer, double-click a table to see its rows.
2. Mod T opens a query; write your SQL and run it with Mod Enter.
3. To save the result, use **Export**: CSV, Excel, JSON, and others.

To write to the database, change “Read-only” from the status bar.

## Frequently asked questions

### Is NodiDB free?

Yes, with no paid version, no account, and no limit on connections.

### Which databases does it work with?

PostgreSQL, CockroachDB, MySQL, MariaDB, TiDB, SQL Server, SQLite, ClickHouse, DuckDB, Firebird, and libSQL (Turso). The last
four are query-only. Oracle, Snowflake, BigQuery, and Redshift don’t work yet.

### Where does NodiDB store my data?

On your computer. Connections, history, and saved queries go to a local file, and passwords go to the system keychain. Nothing is
sent to any NodiDB server, because there isn’t one.

### Is it safe to use in production?

Use a database user that can only read: that way the server itself prevents changes. Also mark the connection as Production and
leave “Read-only” on. A query timeout of 10 or 15 seconds avoids loading the server.

### What does the server see when I connect?

Your user, your IP, and your queries, as with any client. PostgreSQL and SQL Server also see the program name, `NodiDB`, which you
can change under Advanced, and SQL Server sees your computer’s name. Over an SSH tunnel, the database sees the SSH server’s IP.
