-- Datos de ejemplo para probar NodiDB contra PostgreSQL real.
-- Tipos variados a propósito (numeric, jsonb, uuid, arrays, enum, fechas, inet, interval, bytea).

CREATE TYPE order_status AS ENUM ('pending', 'paid', 'shipped', 'cancelled');

CREATE TABLE customers (
  id          serial PRIMARY KEY,
  email       varchar(255) NOT NULL UNIQUE,
  first_name  varchar(80)  NOT NULL,
  last_name   varchar(80)  NOT NULL,
  birth_date  date,
  is_vip      boolean      NOT NULL DEFAULT false,
  tags        text[]       NOT NULL DEFAULT '{}',
  last_ip     inet,
  created_at  timestamptz  NOT NULL DEFAULT now()
);
COMMENT ON TABLE customers IS 'Clientes de la tienda';
COMMENT ON COLUMN customers.is_vip IS 'Clientes con descuento permanente';

CREATE TABLE categories (
  id        serial PRIMARY KEY,
  name      varchar(80) NOT NULL,
  parent_id integer REFERENCES categories(id)
);

CREATE TABLE products (
  id          serial PRIMARY KEY,
  sku         uuid          NOT NULL DEFAULT gen_random_uuid() UNIQUE,
  name        varchar(160)  NOT NULL,
  category_id integer       NOT NULL REFERENCES categories(id),
  price       numeric(12,2) NOT NULL CHECK (price >= 0),
  attributes  jsonb         NOT NULL DEFAULT '{}',
  thumbnail   bytea
);
CREATE INDEX products_category_idx ON products (category_id);

CREATE TABLE orders (
  id           bigserial PRIMARY KEY,
  customer_id  integer      NOT NULL REFERENCES customers(id),
  status       order_status NOT NULL DEFAULT 'pending',
  total        numeric(12,2) NOT NULL DEFAULT 0,
  delivery_eta interval,
  created_at   timestamp    NOT NULL DEFAULT now()
);
CREATE INDEX orders_customer_idx ON orders (customer_id);

CREATE TABLE order_items (
  order_id   bigint  NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  product_id integer NOT NULL REFERENCES products(id),
  quantity   integer NOT NULL CHECK (quantity > 0),
  unit_price numeric(12,2) NOT NULL,
  PRIMARY KEY (order_id, product_id)
);

CREATE TABLE customer_profiles (
  customer_id integer PRIMARY KEY REFERENCES customers(id),
  bio         text,
  avatar_url  text
);

CREATE VIEW paid_orders AS
  SELECT o.id, c.email, o.total, o.created_at
  FROM orders o JOIN customers c ON c.id = o.customer_id
  WHERE o.status = 'paid';

CREATE FUNCTION customer_total(cid integer) RETURNS numeric
  LANGUAGE sql STABLE AS $$ SELECT COALESCE(sum(total), 0) FROM orders WHERE customer_id = cid $$;

INSERT INTO categories (name, parent_id) VALUES
  ('Electrónica', NULL), ('Portátiles', 1), ('Audio', 1), ('Hogar', NULL), ('Cocina', 4);

INSERT INTO customers (email, first_name, last_name, birth_date, is_vip, tags, last_ip, created_at)
SELECT
  'cliente' || g || '@ejemplo.com',
  (ARRAY['Ana','Luis','María','Jorge','Lucía','Pedro','Sofía','Diego'])[1 + g % 8],
  (ARRAY['García','López','Martín','Sánchez','Pérez','Gómez'])[1 + g % 6],
  date '1970-01-01' + (g * 97 % 18000),
  g % 10 = 0,
  CASE WHEN g % 3 = 0 THEN ARRAY['newsletter'] WHEN g % 5 = 0 THEN ARRAY['vip', 'b2b'] ELSE '{}' END,
  ('10.0.' || (g % 255) || '.' || (g * 7 % 255))::inet,
  now() - (g || ' hours')::interval
FROM generate_series(1, 2000) g;

INSERT INTO customer_profiles (customer_id, bio)
SELECT id, 'Perfil de ' || first_name FROM customers WHERE id % 4 = 0;

INSERT INTO products (name, category_id, price, attributes)
SELECT
  'Producto ' || g,
  1 + g % 5,
  round((5 + random() * 1500)::numeric, 2),
  jsonb_build_object('color', (ARRAY['negro','blanco','rojo'])[1 + g % 3], 'stock', g * 3 % 120)
FROM generate_series(1, 300) g;

INSERT INTO orders (customer_id, status, total, delivery_eta, created_at)
SELECT
  1 + (g * 13 % 2000),
  (ARRAY['pending','paid','shipped','cancelled']::order_status[])[1 + g % 4],
  0,
  ((g % 10) || ' days ' || (g % 24) || ' hours')::interval,
  now() - (g || ' minutes')::interval
FROM generate_series(1, 20000) g;

INSERT INTO order_items (order_id, product_id, quantity, unit_price)
SELECT o.id, 1 + (o.id * k % 300), 1 + (o.id + k) % 4, p.price
FROM orders o
CROSS JOIN generate_series(1, 3) k
JOIN products p ON p.id = 1 + (o.id * k % 300)
ON CONFLICT DO NOTHING;

UPDATE orders o SET total = s.sum FROM (
  SELECT order_id, sum(quantity * unit_price) AS sum FROM order_items GROUP BY order_id
) s WHERE s.order_id = o.id;

ANALYZE;
