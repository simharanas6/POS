/*
# Product categories table

1. New Tables
- `product_categories`
  Lets the super admin define the list of product categories used across
  the app, instead of a fixed hardcoded list.
  - `id` (uuid, primary key)
  - `name` (text, unique, not null)
  - `created_at` (timestamp)

2. Security
- RLS enabled; four policies for authenticated (any signed-in staff can
  read; only the app UI exposes category management to super admins).
- Grants: SELECT/INSERT/UPDATE/DELETE to authenticated.
*/

CREATE TABLE IF NOT EXISTS product_categories (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text UNIQUE NOT NULL,
  created_at timestamptz DEFAULT now()
);

ALTER TABLE product_categories ENABLE ROW LEVEL SECURITY;

GRANT SELECT, INSERT, UPDATE, DELETE ON product_categories TO authenticated;

DROP POLICY IF EXISTS "product_categories_select" ON product_categories;
CREATE POLICY "product_categories_select" ON product_categories FOR SELECT
TO authenticated USING (true);

DROP POLICY IF EXISTS "product_categories_insert" ON product_categories;
CREATE POLICY "product_categories_insert" ON product_categories FOR INSERT
TO authenticated WITH CHECK (true);

DROP POLICY IF EXISTS "product_categories_update" ON product_categories;
CREATE POLICY "product_categories_update" ON product_categories FOR UPDATE
TO authenticated USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "product_categories_delete" ON product_categories;
CREATE POLICY "product_categories_delete" ON product_categories FOR DELETE
TO authenticated USING (true);

INSERT INTO product_categories (name)
SELECT c FROM (VALUES ('Ground Spices'), ('Blended Masala'), ('Whole Spices'), ('Other')) AS v(c)
WHERE NOT EXISTS (SELECT 1 FROM product_categories WHERE name = v.c);
