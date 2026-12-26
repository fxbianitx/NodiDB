# 13 AI agents

It lets Claude, Cursor, VS Code, and others work with your saved connections, **always read-only**. The full guide, with examples,
is in [AI agents](../../agentes_ia.md).

## In Settings › AI agents

- **Allow AI agents:** off by default.
- **Port** (47615) and **key**, which can be copied or regenerated.
- **Reject heavy queries** from a given number of rows, in Production and Staging.
- **Connect with one click:** Claude Code, Claude Desktop, Cursor, VS Code, and Claude Code in WSL. It only touches the `nodidb`
  entry in their configuration and saves a copy first.
- **Manual configuration** for other clients.

## What an agent can use

| Tool | What it does |
|---|---|
| `list_connections` | Name, engine, environment, database, and whether it’s read-only. Never passwords |
| `list_databases` | A connection’s databases |
| `list_tables` | Tables and views, with estimated rows |
| `describe_table` | Columns, indexes, and relationships |
| `query` | One read statement. 100 rows by default, 1,000 at most; long texts are clipped |
| `open_table` | Opens a table in NodiDB, filtered |
| `open_query` | Leaves a query written, **without running it** |

NodiDB has to be open. The server only listens on this computer and requires the key.

## `nodidb://` links

`nodidb://open?…` opens a table with filters and `nodidb://query?…` leaves a query written. They never run SQL. They work even when
agents are off. A `filter=` accepts several conditions with `AND`, and lists and text as in SQL: `id IN (1, 2)`,
`status = 'closed'`.

“Regenerate key” asks first, because it disconnects the agents using the current one.

## Frequently asked questions

### How do I connect Claude or Cursor to my database?

Turn on “Allow AI agents” in Settings and click your program’s button. NodiDB writes the configuration; then restart that program.
NodiDB has to be open.

### Can the AI delete or change data?

No. It can only read, even if the connection allows writing. If it wants to propose a change, it leaves the query written and you
run it.

### Does the AI see my passwords?

No. It sees each connection’s name, engine, and database, never the passwords.

### Does my data leave my computer?

What the agent reads reaches that AI’s provider, like everything you type to it. That’s why it’s off by default: check first
whether your company allows it.
