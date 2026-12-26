-- Base SQLite de ejemplo para probar NodiDB. Regenerar: sqlite3 tienda.db < tienda.sql
PRAGMA foreign_keys = ON;
CREATE TABLE categories (id INTEGER PRIMARY KEY, name TEXT NOT NULL, parent_id INTEGER REFERENCES categories(id));
CREATE TABLE customers (
  id INTEGER PRIMARY KEY,
  email TEXT NOT NULL UNIQUE,
  first_name TEXT NOT NULL,
  last_name TEXT NOT NULL,
  is_vip BOOLEAN NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE products (
  id INTEGER PRIMARY KEY,
  name TEXT NOT NULL,
  category_id INTEGER NOT NULL REFERENCES categories(id),
  price NUMERIC(12,2) NOT NULL,
  attributes TEXT -- JSON
);
CREATE INDEX products_category_idx ON products(category_id);
CREATE TABLE orders (
  id INTEGER PRIMARY KEY,
  customer_id INTEGER NOT NULL REFERENCES customers(id),
  status TEXT NOT NULL CHECK (status IN ('pending', 'paid', 'shipped', 'cancelled')),
  total NUMERIC(12,2) NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);
CREATE INDEX orders_customer_idx ON orders(customer_id);
CREATE TABLE order_items (
  order_id INTEGER NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  product_id INTEGER NOT NULL REFERENCES products(id),
  quantity INTEGER NOT NULL CHECK (quantity > 0),
  unit_price NUMERIC(12,2) NOT NULL,
  PRIMARY KEY (order_id, product_id)
);
CREATE VIEW paid_orders AS
  SELECT o.id, c.email, o.total, o.created_at FROM orders o JOIN customers c ON c.id = o.customer_id WHERE o.status = 'paid';

INSERT INTO categories (name, parent_id) VALUES ('Electrónica', NULL), ('Portátiles', 1), ('Audio', 1), ('Hogar', NULL), ('Cocina', 4);
WITH RECURSIVE n(i) AS (SELECT 1 UNION ALL SELECT i + 1 FROM n WHERE i < 2000)
INSERT INTO customers (email, first_name, last_name, is_vip, created_at)
SELECT 'cliente' || i || '@ejemplo.com',
       CASE i % 4 WHEN 0 THEN 'Ana' WHEN 1 THEN 'Luis' WHEN 2 THEN 'María' ELSE 'Jorge' END,
       CASE i % 3 WHEN 0 THEN 'García' WHEN 1 THEN 'López' ELSE 'Martín' END,
       i % 10 = 0, datetime('now', '-' || i || ' hours') FROM n;
WITH RECURSIVE n(i) AS (SELECT 1 UNION ALL SELECT i + 1 FROM n WHERE i < 300)
INSERT INTO products (name, category_id, price, attributes)
SELECT 'Producto ' || i, 1 + i % 5, round(5 + (i * 37 % 1500) + 0.99, 2), json_object('stock', i * 3 % 120) FROM n;
WITH RECURSIVE n(i) AS (SELECT 1 UNION ALL SELECT i + 1 FROM n WHERE i < 20000)
INSERT INTO orders (customer_id, status, created_at)
SELECT 1 + i * 13 % 2000, CASE i % 4 WHEN 0 THEN 'pending' WHEN 1 THEN 'paid' WHEN 2 THEN 'shipped' ELSE 'cancelled' END,
       datetime('now', '-' || i || ' minutes') FROM n;
INSERT OR IGNORE INTO order_items (order_id, product_id, quantity, unit_price)
SELECT o.id, p.id, 1 + (o.id + k.k) % 4, p.price
FROM orders o, (SELECT 1 AS k UNION ALL SELECT 2 UNION ALL SELECT 3) k JOIN products p ON p.id = 1 + o.id * k.k % 300;
UPDATE orders SET total = (SELECT round(sum(quantity * unit_price), 2) FROM order_items WHERE order_id = orders.id);
