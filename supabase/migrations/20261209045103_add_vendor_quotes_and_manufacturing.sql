/*
# Vendor price quotes + manufacturing batches

1. New Tables
- `vendor_price_quotes`
  Tracks the price individual vendors quote for the same material, across
  locations/markets, so the cheapest source can be recommended.
  - `id` (uuid, primary key)
  - `vendor_id` (uuid, nullable link to vendors)
  - `vendor_name` (text, snapshot of vendor name)
  - `material_name` (text, not null)
  - `unit` (text, default 'kg')
  - `unit_price` (numeric, not null)
  - `location` (text, market or city where the vendor operates)
  - `quoted_on` (date)
  - `notes` (text)
  - `created_at` / `updated_at` (timestamps)
- `manufacturing_batches`
  Tracks what is being made and how much, from planning to finished.
  - `id` (uuid, primary key)
  - `product_name` (text, not null — what is being produced)
  - `quantity` (numeric, not null)
  - `unit` (text, default 'kg')
  - `materials_summary` (text, free-text list of raw materials used)
  - `status` (text: 'planned' | 'in_progress' | 'completed')
  - `started_on` (date)
  - `expected_date` (date)
  - `notes` (text)
  - `created_by` (uuid, nullable)
  - `created_at` / `updated_at` (timestamps)

2. Security
- RLS enabled on both tables.
- Four separate policies per table (select/insert/update/delete) for
  authenticated users, matching the existing team-shared pattern where any
  signed-in staff member can work with sourcing records.
- Grants: SELECT/INSERT/UPDATE/DELETE to authenticated only.
*/

CREATE TABLE IF NOT EXISTS vendor_price_quotes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  vendor_id uuid REFERENCES vendors(id) ON DELETE SET NULL,
  vendor_name text,
  material_name text NOT NULL,
  unit text NOT NULL DEFAULT 'kg',
  unit_price numeric(12,2) NOT NULL DEFAULT 0,
  location text,
  quoted_on date DEFAULT CURRENT_DATE,
  notes text,
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);

CREATE TABLE IF NOT EXISTS manufacturing_batches (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  product_name text NOT NULL,
  quantity numeric(12,3) NOT NULL DEFAULT 0,
  unit text NOT NULL DEFAULT 'kg',
  materials_summary text,
  status text NOT NULL DEFAULT 'planned' CHECK (status IN ('planned','in_progress','completed')),
  started_on date,
  expected_date date,
  notes text,
  created_by uuid,
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);

ALTER TABLE vendor_price_quotes ENABLE ROW LEVEL SECURITY;
ALTER TABLE manufacturing_batches ENABLE ROW LEVEL SECURITY;

GRANT SELECT, INSERT, UPDATE, DELETE ON vendor_price_quotes TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON manufacturing_batches TO authenticated;

DROP POLICY IF EXISTS "vendor_price_quotes_select" ON vendor_price_quotes;
CREATE POLICY "vendor_price_quotes_select" ON vendor_price_quotes FOR SELECT
TO authenticated USING (true);

DROP POLICY IF EXISTS "vendor_price_quotes_insert" ON vendor_price_quotes;
CREATE POLICY "vendor_price_quotes_insert" ON vendor_price_quotes FOR INSERT
TO authenticated WITH CHECK (true);

DROP POLICY IF EXISTS "vendor_price_quotes_update" ON vendor_price_quotes;
CREATE POLICY "vendor_price_quotes_update" ON vendor_price_quotes FOR UPDATE
TO authenticated USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "vendor_price_quotes_delete" ON vendor_price_quotes;
CREATE POLICY "vendor_price_quotes_delete" ON vendor_price_quotes FOR DELETE
TO authenticated USING (true);

DROP POLICY IF EXISTS "manufacturing_batches_select" ON manufacturing_batches;
CREATE POLICY "manufacturing_batches_select" ON manufacturing_batches FOR SELECT
TO authenticated USING (true);

DROP POLICY IF EXISTS "manufacturing_batches_insert" ON manufacturing_batches;
CREATE POLICY "manufacturing_batches_insert" ON manufacturing_batches FOR INSERT
TO authenticated WITH CHECK (true);

DROP POLICY IF EXISTS "manufacturing_batches_update" ON manufacturing_batches;
CREATE POLICY "manufacturing_batches_update" ON manufacturing_batches FOR UPDATE
TO authenticated USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "manufacturing_batches_delete" ON manufacturing_batches;
CREATE POLICY "manufacturing_batches_delete" ON manufacturing_batches FOR DELETE
TO authenticated USING (true);
