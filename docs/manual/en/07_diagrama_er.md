# 07 ER diagram

It draws a schema’s tables and their foreign keys, and lays them out so the lines cross as little as possible.

**To open it:** a schema’s menu (complete), a table’s menu (focused on it and its neighbors), “View in diagram” in the viewer, or
the palette.

## Toolbar

- **Search table** and a count of tables and relationships.
- **What to show:** all columns, keys only, or names only.
- **Neighbors** (when focused): direct, up to 2 levels, or all connected. The focus can be removed.
- Zoom out, zoom in, and fit to view.
- **More options:** lay out horizontally or vertically, rearrange (discards what you moved by hand), legend, and read the schema
  again.

## On the canvas

- Drag tables: their position is remembered per schema.
- Hovering over a table highlights its parents and children; over a line, it explains the relationship.
- One click opens the details: columns with a filter, what it points to, and what references it. A double click opens the table.
- Tables with more than 12 columns are folded (“+N more”).
- Minimap and legend.

**A table’s menu:** Open data · View structure · New SELECT query · Center on its relationships. In a saved diagram, also Add
related tables and Remove from diagram.

## Save

“Save” gives it a name and keeps tables, positions, view, and zoom; from then on every change is saved automatically. It’s under
Saved › Diagrams, where you can open, rename, duplicate, and delete it. If a table no longer exists in the database, you’re told.

## Export

- **Image:** PNG, PNG with a transparent background, or SVG. A very large diagram comes out as a reduced PNG, and you’re told.
- **Text:** Mermaid (`.mmd`), DBML, or SQL (`CREATE TABLE`), to a file or the clipboard. Names with spaces or capitals are quoted;
  in Mermaid columns, which don’t allow it, the space becomes `_`.

## Styles

NodiDB, SQL Server (like Management Studio), and MySQL (like Workbench). Choose one in [Settings](12_ajustes.md).

## Frequently asked questions

### How do I generate the diagram of an existing database?

Right-click the schema › “View schema ER diagram”. It draws itself from the foreign keys.

### Can I export it to Mermaid or DBML?

Yes, and also to PNG, SVG, and SQL. Not to PDF.

### Why are there no lines between my tables?

Because they have no foreign keys declared in the database. NodiDB doesn’t guess relationships from column names.

### Can I design new tables in the diagram?

No. The diagram shows what’s in the database; it doesn’t create or change tables.
