/*
# Business expansion: sourcing, stalls, accounting, unified team

1. New Tables
- `vendors`: supplier directory - name, contact person, phone, email, address,
  category of goods supplied, notes, active flag.
- `raw_imports`: raw material purchases - vendor, material name, quantity,
  unit, unit cost, total cost, invoice/bill reference, import date, notes.
- `stalls`: sales-event stalls (name, location, start date, end date, notes,
  status: planned/active/closed).
- `stall_stock`: per-stall product allocations with opening_quantity and
  closing_quantity, linked to a stall and a product.
- `stall_sales`: individual sales recorded at a stall - stall, product,
  customer (nullable), quantity, unit price, line total, sold by (user), sold at.
- `transactions`: accounting ledger - type ('income'|'expense'), category,
  amount, description, reference (e.g. invoice_no or raw_import id),
  transaction date, created by.

2. Modified Tables
- `invoices`: added `delivery_charge` numeric (default 0) and `stall_id`
  uuid (nullable, references stalls) so a bill can be tagged to a stall event
  and carry a delivery fee.
- `orders`: no schema change (auto-created per invoice already).
- Unification of users/employees: `app_users` gains HR columns - phone,
  employee_role (job title), join_date, salary, so staff logins and employee
  records live in one place. `employees` is kept (not dropped) but the app now
  reads/writes the unified columns on app_users.

3. Security
- RLS enabled on all new tables with authenticated-only policies (any signed-in
  staff member can manage them), matching the existing model.
- Column-restricted UPDATE on app_users: regular users may only update their
  own HR info fields is NOT permitted; only super admins manage these via
  existing policy. HR columns are updatable only by super admins through the
  existing app_users_update policy; the grant is limited to the new columns
  for non-super paths not needed - keeping the table-level grant already
  restricted by the super-admin-only UPDATE policy.
- Grants: SELECT/INSERT/UPDATE/DELETE to authenticated + service_role on the
  new tables (company_info-style single row not needed here).

4. Notes
- Existing invoice rows keep working: delivery_charge defaults to 0,
  stall_id is nullable.
- All changes idempotent (IF NOT EXISTS / DO blocks for column adds).
*/

CREATE TABLE IF NOT EXISTS vendors (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  contact_person text,
  phone text,
  email text,
  address text,
  category text,
  notes text,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS raw_imports (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  vendor_id uuid REFERENCES vendors(id) ON DELETE SET NULL,
  vendor_name text,
  material_name text NOT NULL,
  quantity numeric(12,3) NOT NULL DEFAULT 0,
  unit text NOT NULL DEFAULT 'kg',
  unit_cost numeric(12,2) NOT NULL DEFAULT 0,
  total_cost numeric(12,2) NOT NULL DEFAULT 0,
  bill_reference text,
  import_date date NOT NULL DEFAULT current_date,
  notes text,
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS stalls (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  location text,
  start_date date,
  end_date date,
  status text NOT NULL DEFAULT 'planned' CHECK (status IN ('planned','active','closed')),
  notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS stall_stock (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  stall_id uuid NOT NULL REFERENCES stalls(id) ON DELETE CASCADE,
  product_id uuid REFERENCES products(id) ON DELETE CASCADE,
  opening_quantity numeric(12,3) NOT NULL DEFAULT 0,
  closing_quantity numeric(12,3),
  UNIQUE (stall_id, product_id)
);

CREATE TABLE IF NOT EXISTS stall_sales (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  stall_id uuid NOT NULL REFERENCES stalls(id) ON DELETE CASCADE,
  product_id uuid REFERENCES products(id) ON DELETE SET NULL,
  customer_id uuid REFERENCES customers(id) ON DELETE SET NULL,
  customer_name text,
  quantity numeric(12,3) NOT NULL DEFAULT 0,
  unit_price numeric(10,2) NOT NULL DEFAULT 0,
  line_total numeric(12,2) NOT NULL DEFAULT 0,
  sold_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  sold_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS transactions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  type text NOT NULL CHECK (type IN ('income','expense')),
  category text NOT NULL DEFAULT 'general',
  amount numeric(12,2) NOT NULL DEFAULT 0,
  description text,
  reference text,
  transaction_date date NOT NULL DEFAULT current_date,
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- Invoices: delivery charge + stall link
ALTER TABLE invoices ADD COLUMN IF NOT EXISTS delivery_charge numeric(10,2) NOT NULL DEFAULT 0;
ALTER TABLE invoices ADD COLUMN IF NOT EXISTS stall_id uuid REFERENCES stalls(id) ON DELETE SET NULL;

-- Unified team: HR fields on app_users
ALTER TABLE app_users ADD COLUMN IF NOT EXISTS phone text;
ALTER TABLE app_users ADD COLUMN IF NOT EXISTS employee_role text;
ALTER TABLE app_users ADD COLUMN IF NOT EXISTS join_date date;
ALTER TABLE app_users ADD COLUMN IF NOT EXISTS salary numeric(12,2);

ALTER TABLE vendors ENABLE ROW LEVEL SECURITY;
ALTER TABLE raw_imports ENABLE ROW LEVEL SECURITY;
ALTER TABLE stalls ENABLE ROW LEVEL SECURITY;
ALTER TABLE stall_stock ENABLE ROW LEVEL SECURITY;
ALTER TABLE stall_sales ENABLE ROW LEVEL SECURITY;
ALTER TABLE transactions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "vendors_select" ON vendors;
CREATE POLICY "vendors_select" ON vendors FOR SELECT TO authenticated USING (true);
DROP POLICY IF EXISTS "vendors_insert" ON vendors;
CREATE POLICY "vendors_insert" ON vendors FOR INSERT TO authenticated WITH CHECK (true);
DROP POLICY IF EXISTS "vendors_update" ON vendors;
CREATE POLICY "vendors_update" ON vendors FOR UPDATE TO authenticated USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS "vendors_delete" ON vendors;
CREATE POLICY "vendors_delete" ON vendors FOR DELETE TO authenticated USING (true);

DROP POLICY IF EXISTS "raw_imports_select" ON raw_imports;
CREATE POLICY "raw_imports_select" ON raw_imports FOR SELECT TO authenticated USING (true);
DROP POLICY IF EXISTS "raw_imports_insert" ON raw_imports;
CREATE POLICY "raw_imports_insert" ON raw_imports FOR INSERT TO authenticated WITH CHECK (true);
DROP POLICY IF EXISTS "raw_imports_update" ON raw_imports;
CREATE POLICY "raw_imports_update" ON raw_imports FOR UPDATE TO authenticated USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS "raw_imports_delete" ON raw_imports;
CREATE POLICY "raw_imports_delete" ON raw_imports FOR DELETE TO authenticated USING (true);

DROP POLICY IF EXISTS "stalls_select" ON stalls;
CREATE POLICY "stalls_select" ON stalls FOR SELECT TO authenticated USING (true);
DROP POLICY IF EXISTS "stalls_insert" ON stalls;
CREATE POLICY "stalls_insert" ON stalls FOR INSERT TO authenticated WITH CHECK (true);
DROP POLICY IF EXISTS "stalls_update" ON stalls;
CREATE POLICY "stalls_update" ON stalls FOR UPDATE TO authenticated USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS "stalls_delete" ON stalls;
CREATE POLICY "stalls_delete" ON stalls FOR DELETE TO authenticated USING (true);

DROP POLICY IF EXISTS "stall_stock_select" ON stall_stock;
CREATE POLICY "stall_stock_select" ON stall_stock FOR SELECT TO authenticated USING (true);
DROP POLICY IF EXISTS "stall_stock_insert" ON stall_stock;
CREATE POLICY "stall_stock_insert" ON stall_stock FOR INSERT TO authenticated WITH CHECK (true);
DROP POLICY IF EXISTS "stall_stock_update" ON stall_stock;
CREATE POLICY "stall_stock_update" ON stall_stock FOR UPDATE TO authenticated USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS "stall_stock_delete" ON stall_stock;
CREATE POLICY "stall_stock_delete" ON stall_stock FOR DELETE TO authenticated USING (true);

DROP POLICY IF EXISTS "stall_sales_select" ON stall_sales;
CREATE POLICY "stall_sales_select" ON stall_sales FOR SELECT TO authenticated USING (true);
DROP POLICY IF EXISTS "stall_sales_insert" ON stall_sales;
CREATE POLICY "stall_sales_insert" ON stall_sales FOR INSERT TO authenticated WITH CHECK (true);
DROP POLICY IF EXISTS "stall_sales_update" ON stall_sales;
CREATE POLICY "stall_sales_update" ON stall_sales FOR UPDATE TO authenticated USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS "stall_sales_delete" ON stall_sales;
CREATE POLICY "stall_sales_delete" ON stall_sales FOR DELETE TO authenticated USING (true);

DROP POLICY IF EXISTS "transactions_select" ON transactions;
CREATE POLICY "transactions_select" ON transactions FOR SELECT TO authenticated USING (true);
DROP POLICY IF EXISTS "transactions_insert" ON transactions;
CREATE POLICY "transactions_insert" ON transactions FOR INSERT TO authenticated WITH CHECK (true);
DROP POLICY IF EXISTS "transactions_update" ON transactions;
CREATE POLICY "transactions_update" ON transactions FOR UPDATE TO authenticated USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS "transactions_delete" ON transactions;
CREATE POLICY "transactions_delete" ON transactions FOR DELETE TO authenticated USING (true);

GRANT SELECT, INSERT, UPDATE, DELETE ON vendors, raw_imports, stalls, stall_stock, stall_sales, transactions TO authenticated, service_role;
GRANT UPDATE (phone, employee_role, join_date, salary) ON app_users TO authenticated;
