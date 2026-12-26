-- Datos de ejemplo para probar NodiDB contra MySQL real (mismo modelo que docker/postgres).
-- Tipos variados a propósito (DECIMAL, JSON, ENUM, SET, fechas, TIME, BIT, BLOB, UNSIGNED, YEAR).

SET NAMES utf8mb4;
SET SESSION cte_max_recursion_depth = 30000;

CREATE TABLE customers (
  id          INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  email       VARCHAR(255) NOT NULL UNIQUE,
  first_name  VARCHAR(80)  NOT NULL,
  last_name   VARCHAR(80)  NOT NULL,
  birth_date  DATE,
  is_vip      TINYINT(1)   NOT NULL DEFAULT 0 COMMENT 'Clientes con descuento permanente',
  tags        SET('newsletter', 'vip', 'b2b') NOT NULL DEFAULT '',
  last_ip     VARCHAR(45),
  created_at  TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP
) COMMENT 'Clientes de la tienda';

CREATE TABLE categories (
  id        INT AUTO_INCREMENT PRIMARY KEY,
  name      VARCHAR(80) NOT NULL,
  parent_id INT,
  CONSTRAINT categories_parent_fk FOREIGN KEY (parent_id) REFERENCES categories(id)
);

CREATE TABLE products (
  id          INT AUTO_INCREMENT PRIMARY KEY,
  sku         CHAR(36)      NOT NULL UNIQUE,
  name        VARCHAR(160)  NOT NULL,
  category_id INT           NOT NULL,
  price       DECIMAL(12,2) NOT NULL CHECK (price >= 0),
  weight_kg   FLOAT,
  attributes  JSON          NOT NULL,
  in_stock    BIT(1)        NOT NULL DEFAULT b'1',
  launch_year YEAR,
  thumbnail   BLOB,
  INDEX products_category_idx (category_id),
  CONSTRAINT products_category_fk FOREIGN KEY (category_id) REFERENCES categories(id)
);

CREATE TABLE orders (
  id           BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  customer_id  INT UNSIGNED  NOT NULL,
  status       ENUM('pending', 'paid', 'shipped', 'cancelled') NOT NULL DEFAULT 'pending',
  total        DECIMAL(12,2) NOT NULL DEFAULT 0,
  delivery_eta TIME,
  created_at   DATETIME(3)   NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  INDEX orders_customer_idx (customer_id),
  CONSTRAINT orders_customer_fk FOREIGN KEY (customer_id) REFERENCES customers(id)
);

CREATE TABLE order_items (
  order_id   BIGINT UNSIGNED NOT NULL,
  product_id INT             NOT NULL,
  quantity   INT             NOT NULL CHECK (quantity > 0),
  unit_price DECIMAL(12,2)   NOT NULL,
  PRIMARY KEY (order_id, product_id),
  CONSTRAINT order_items_order_fk FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE CASCADE,
  CONSTRAINT order_items_product_fk FOREIGN KEY (product_id) REFERENCES products(id)
);

CREATE TABLE customer_profiles (
  customer_id INT UNSIGNED PRIMARY KEY,
  bio         TEXT,
  avatar_url  TEXT,
  CONSTRAINT customer_profiles_customer_fk FOREIGN KEY (customer_id) REFERENCES customers(id)
);

CREATE VIEW paid_orders AS
  SELECT o.id, c.email, o.total, o.created_at
  FROM orders o JOIN customers c ON c.id = o.customer_id
  WHERE o.status = 'paid';

CREATE FUNCTION customer_total(cid INT) RETURNS DECIMAL(12,2)
  READS SQL DATA
  RETURN (SELECT COALESCE(SUM(total), 0) FROM orders WHERE customer_id = cid);

INSERT INTO categories (name, parent_id) VALUES
  ('Electrónica', NULL), ('Portátiles', 1), ('Audio', 1), ('Hogar', NULL), ('Cocina', 4);

INSERT INTO customers (email, first_name, last_name, birth_date, is_vip, tags, last_ip, created_at)
WITH RECURSIVE g(n) AS (SELECT 1 UNION ALL SELECT n + 1 FROM g WHERE n < 2000)
SELECT
  CONCAT('cliente', n, '@ejemplo.com'),
  ELT(1 + n % 8, 'Ana', 'Luis', 'María', 'Jorge', 'Lucía', 'Pedro', 'Sofía', 'Diego'),
  ELT(1 + n % 6, 'García', 'López', 'Martín', 'Sánchez', 'Pérez', 'Gómez'),
  DATE_ADD('1970-01-01', INTERVAL (n * 97 % 18000) DAY),
  n % 10 = 0,
  CASE WHEN n % 3 = 0 THEN 'newsletter' WHEN n % 5 = 0 THEN 'vip,b2b' ELSE '' END,
  CONCAT('10.0.', n % 255, '.', n * 7 % 255),
  NOW() - INTERVAL n HOUR
FROM g;

INSERT INTO customer_profiles (customer_id, bio)
SELECT id, CONCAT('Perfil de ', first_name) FROM customers WHERE id % 4 = 0;

INSERT INTO products (sku, name, category_id, price, weight_kg, attributes, in_stock, launch_year)
WITH RECURSIVE g(n) AS (SELECT 1 UNION ALL SELECT n + 1 FROM g WHERE n < 300)
SELECT
  UUID(),
  CONCAT('Producto ', n),
  1 + n % 5,
  ROUND(5 + (n * 37 % 1500) + (n % 100) / 100, 2),
  (n % 50) / 10,
  JSON_OBJECT('color', ELT(1 + n % 3, 'negro', 'blanco', 'rojo'), 'stock', n * 3 % 120),
  n % 7 <> 0,
  2015 + n % 10
FROM g;

INSERT INTO orders (customer_id, status, total, delivery_eta, created_at)
WITH RECURSIVE g(n) AS (SELECT 1 UNION ALL SELECT n + 1 FROM g WHERE n < 20000)
SELECT
  1 + (n * 13 % 2000),
  ELT(1 + n % 4, 'pending', 'paid', 'shipped', 'cancelled'),
  0,
  SEC_TO_TIME((n % 10) * 86400 + (n % 24) * 3600),
  NOW(3) - INTERVAL n MINUTE
FROM g;

INSERT IGNORE INTO order_items (order_id, product_id, quantity, unit_price)
SELECT o.id, 1 + (o.id * k.k % 300), 1 + (o.id + k.k) % 4, p.price
FROM orders o
CROSS JOIN (SELECT 1 AS k UNION ALL SELECT 2 UNION ALL SELECT 3) k
JOIN products p ON p.id = 1 + (o.id * k.k % 300);

UPDATE orders o JOIN (
  SELECT order_id, SUM(quantity * unit_price) AS s FROM order_items GROUP BY order_id
) t ON t.order_id = o.id
SET o.total = t.s;

ANALYZE TABLE customers, categories, products, orders, order_items, customer_profiles;
