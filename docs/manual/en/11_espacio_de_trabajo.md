# 11 Workspace

It brings everything together in one window: top bar, activity bar, sidebar, tabs, bottom panel, and status bar.

## Tabs

- Types: query, table, ER diagram, and settings. Opening something already open takes you to its tab.
- Drag them to reorder. **Menu:** Close · Close others · Close to the right · Close all · Pin or Unpin.
- Closing several at once respects pinned tabs and tables with unsaved rows.
- **Reopen** (Mod Shift T) brings back up to the last 20.
- They’re saved per connection and come back when you open it, with their SQL.
- Closing with unsaved changes asks for confirmation; so does closing the window.

## Panels and windows

- The sidebar and bottom panel can be resized and hidden. The bottom one can be maximized.
- **Connection selector** in the top bar: switch, open another in a new window, or disconnect.
- Several connections at once means several windows. Settings and the connection list stay in sync between them.

## Status bar

Connection, engine, database, write permission, selection statistics, cursor position, duration and rows of the last query, and
zoom when it isn’t 100%. In Production, the connection’s part is painted red.

## Frequently asked questions

### Do I lose my tabs when I close?

No. They’re saved per connection, with their SQL, and come back when you connect again.

### How do I know if I’m in production?

The status bar turns red if the connection is marked as Production.
