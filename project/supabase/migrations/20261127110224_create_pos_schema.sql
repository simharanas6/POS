/*
# Kashyap's Kairuchi POS - core schema

1. New Tables
- `app_users`: staff directory linked to Supabase auth users. Holds the login id,
  email, full name, role ('super_admin' or 'office_manager'), active flag and
  timestamps. Roles are stored in raw_app_meta_data on the auth user AND mirrored
  here for display/management.
- `products`: spice products with SKU, name, category, unit, selling price,
  cost price, stock quantity, low-stock threshold and active flag.
- `customers`: customer records with name, phone, email, address, city, state,
  pincode and free-form notes.
- `invoices`: sales invoices with invoice number, customer, totals (subtotal,
  discount, tax, total), payment method, payment status, channel
  ('counter' or 'online') and the staff member who created it.
- `invoice_items`: line items for each invoice - product, quantity, unit price
  and line total.
- `pre_orders`: customer pre-orders with item description, quantity, expected
  date, status ('pending','confirmed','ready','fulfilled','cancelled') and notes.
- `orders`: online/dispatch orders with order number, customer, items summary,
  total, courier name, tracking number, tracking status
  ('pending','packed','dispatched','in_transit','delivered','cancelled')
  and dispatch/dispatched-at dates.
- `company_info`: single-row corporate profile - legal name, registration
  number, registration status, incorporation date, FSSAI licence number and
  status, GST number, GST status, address, contact details.
- `employees`: staff records for HR purposes - name, phone, email, role/title,
  join date, salary and active flag.
- `activity_log`: audit trail of important actions (user, action, details).

2. Security
- RLS enabled on every table.
- All policies are scoped `TO authenticated` - the app requires sign-in and has
  no public data.
- Every authenticated user can read/write operational data (products, customers,
  invoices, pre_orders, orders, employees, company_info, activity_log).
- `app_users` rows are readable by any authenticated user (needed for the user
  list), but only super admins can insert/update/delete other users' records;
  regular users can update nothing there.
- All grants given to `authenticated` (plus `service_role` for server code).

3. Notes
- Invoice numbers are generated as text (KK-YYYYMMDD-XXXX style) in app code.
- No destructive operations; schema is idempotent.
*/

CREATE TABLE IF NOT EXISTS app_users (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  user_id text UNIQUE NOT NULL,
  email text UNIQUE NOT NULL,
  full_name text NOT NULL,
  role text NOT NULL DEFAULT 'office_manager' CHECK (role IN ('super_admin','office_manager')),
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS products (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  sku text UNIQUE,
  name text NOT NULL,
  category text NOT NULL DEFAULT 'Ground Spices',
  unit text NOT NULL DEFAULT '100g',
  price numeric(10,2) NOT NULL DEFAULT 0,
  cost_price numeric(10,2) NOT NULL DEFAULT 0,
  stock numeric(12,2) NOT NULL DEFAULT 0,
  low_stock_threshold numeric(12,2) NOT NULL DEFAULT 10,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS customers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  phone text,
  email text,
  address text,
  city text,
  state text,
  pincode text,
  notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS invoices (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  invoice_no text UNIQUE NOT NULL,
  customer_id uuid REFERENCES customers(id) ON DELETE SET NULL,
  customer_name text NOT NULL,
  subtotal numeric(12,2) NOT NULL DEFAULT 0,
  discount numeric(12,2) NOT NULL DEFAULT 0,
  tax numeric(12,2) NOT NULL DEFAULT 0,
  total numeric(12,2) NOT NULL DEFAULT 0,
  payment_method text NOT NULL DEFAULT 'cash' CHECK (payment_method IN ('cash','upi','card','bank_transfer')),
  payment_status text NOT NULL DEFAULT 'paid' CHECK (payment_status IN ('paid','pending','refunded')),
  channel text NOT NULL DEFAULT 'counter' CHECK (channel IN ('counter','online')),
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS invoice_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  invoice_id uuid NOT NULL REFERENCES invoices(id) ON DELETE CASCADE,
  product_id uuid REFERENCES products(id) ON DELETE SET NULL,
  product_name text NOT NULL,
  quantity numeric(12,2) NOT NULL DEFAULT 1,
  unit_price numeric(10,2) NOT NULL DEFAULT 0,
  line_total numeric(12,2) NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS pre_orders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  customer_id uuid REFERENCES customers(id) ON DELETE SET NULL,
  customer_name text NOT NULL,
  phone text,
  item_description text NOT NULL,
  quantity numeric(12,2) NOT NULL DEFAULT 1,
  expected_date date,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','confirmed','ready','fulfilled','cancelled')),
  notes text,
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS orders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_no text UNIQUE NOT NULL,
  customer_id uuid REFERENCES customers(id) ON DELETE SET NULL,
  customer_name text NOT NULL,
  items_summary text,
  total numeric(12,2) NOT NULL DEFAULT 0,
  courier_name text,
  tracking_number text,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','packed','dispatched','in_transit','delivered','cancelled')),
  dispatch_date date,
  delivered_at timestamptz,
  notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS company_info (
  id integer PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  legal_name text,
  brand_name text,
  registration_number text,
  registration_status text,
  incorporation_date date,
  fssai_licence_no text,
  fssai_status text,
  fssai_expiry date,
  gst_number text,
  gst_status text,
  registered_address text,
  contact_phone text,
  contact_email text,
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS employees (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  phone text,
  email text,
  role text,
  join_date date,
  salary numeric(12,2),
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS activity_log (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  user_label text,
  action text NOT NULL,
  details text,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE app_users ENABLE ROW LEVEL SECURITY;
ALTER TABLE products ENABLE ROW LEVEL SECURITY;
ALTER TABLE customers ENABLE ROW LEVEL SECURITY;
ALTER TABLE invoices ENABLE ROW LEVEL SECURITY;
ALTER TABLE invoice_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE pre_orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE company_info ENABLE ROW LEVEL SECURITY;
ALTER TABLE employees ENABLE ROW LEVEL SECURITY;
ALTER TABLE activity_log ENABLE ROW LEVEL SECURITY;

-- app_users: everyone signed-in can read the staff directory; only super admins manage it
DROP POLICY IF EXISTS "app_users_select" ON app_users;
CREATE POLICY "app_users_select" ON app_users FOR SELECT
TO authenticated USING (true);

DROP POLICY IF EXISTS "app_users_insert" ON app_users;
CREATE POLICY "app_users_insert" ON app_users FOR INSERT
TO authenticated WITH CHECK (
  EXISTS (SELECT 1 FROM app_users me WHERE me.id = auth.uid() AND me.role = 'super_admin')
);

DROP POLICY IF EXISTS "app_users_update" ON app_users;
CREATE POLICY "app_users_update" ON app_users FOR UPDATE
TO authenticated USING (
  EXISTS (SELECT 1 FROM app_users me WHERE me.id = auth.uid() AND me.role = 'super_admin')
) WITH CHECK (
  EXISTS (SELECT 1 FROM app_users me WHERE me.id = auth.uid() AND me.role = 'super_admin')
);

DROP POLICY IF EXISTS "app_users_delete" ON app_users;
CREATE POLICY "app_users_delete" ON app_users FOR DELETE
TO authenticated USING (
  EXISTS (SELECT 1 FROM app_users me WHERE me.id = auth.uid() AND me.role = 'super_admin')
);

-- Operational tables: any signed-in staff member
DROP POLICY IF EXISTS "products_select" ON products;
CREATE POLICY "products_select" ON products FOR SELECT TO authenticated USING (true);
DROP POLICY IF EXISTS "products_insert" ON products;
CREATE POLICY "products_insert" ON products FOR INSERT TO authenticated WITH CHECK (true);
DROP POLICY IF EXISTS "products_update" ON products;
CREATE POLICY "products_update" ON products FOR UPDATE TO authenticated USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS "products_delete" ON products;
CREATE POLICY "products_delete" ON products FOR DELETE TO authenticated USING (true);

DROP POLICY IF EXISTS "customers_select" ON customers;
CREATE POLICY "customers_select" ON customers FOR SELECT TO authenticated USING (true);
DROP POLICY IF EXISTS "customers_insert" ON customers;
CREATE POLICY "customers_insert" ON customers FOR INSERT TO authenticated WITH CHECK (true);
DROP POLICY IF EXISTS "customers_update" ON customers;
CREATE POLICY "customers_update" ON customers FOR UPDATE TO authenticated USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS "customers_delete" ON customers;
CREATE POLICY "customers_delete" ON customers FOR DELETE TO authenticated USING (true);

DROP POLICY IF EXISTS "invoices_select" ON invoices;
CREATE POLICY "invoices_select" ON invoices FOR SELECT TO authenticated USING (true);
DROP POLICY IF EXISTS "invoices_insert" ON invoices;
CREATE POLICY "invoices_insert" ON invoices FOR INSERT TO authenticated WITH CHECK (true);
DROP POLICY IF EXISTS "invoices_update" ON invoices;
CREATE POLICY "invoices_update" ON invoices FOR UPDATE TO authenticated USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS "invoices_delete" ON invoices;
CREATE POLICY "invoices_delete" ON invoices FOR DELETE TO authenticated USING (true);

DROP POLICY IF EXISTS "invoice_items_select" ON invoice_items;
CREATE POLICY "invoice_items_select" ON invoice_items FOR SELECT TO authenticated USING (true);
DROP POLICY IF EXISTS "invoice_items_insert" ON invoice_items;
CREATE POLICY "invoice_items_insert" ON invoice_items FOR INSERT TO authenticated WITH CHECK (true);
DROP POLICY IF EXISTS "invoice_items_update" ON invoice_items;
CREATE POLICY "invoice_items_update" ON invoice_items FOR UPDATE TO authenticated USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS "invoice_items_delete" ON invoice_items;
CREATE POLICY "invoice_items_delete" ON invoice_items FOR DELETE TO authenticated USING (true);

DROP POLICY IF EXISTS "pre_orders_select" ON pre_orders;
CREATE POLICY "pre_orders_select" ON pre_orders FOR SELECT TO authenticated USING (true);
DROP POLICY IF EXISTS "pre_orders_insert" ON pre_orders;
CREATE POLICY "pre_orders_insert" ON pre_orders FOR INSERT TO authenticated WITH CHECK (true);
DROP POLICY IF EXISTS "pre_orders_update" ON pre_orders;
CREATE POLICY "pre_orders_update" ON pre_orders FOR UPDATE TO authenticated USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS "pre_orders_delete" ON pre_orders;
CREATE POLICY "pre_orders_delete" ON pre_orders FOR DELETE TO authenticated USING (true);

DROP POLICY IF EXISTS "orders_select" ON orders;
CREATE POLICY "orders_select" ON orders FOR SELECT TO authenticated USING (true);
DROP POLICY IF EXISTS "orders_insert" ON orders;
CREATE POLICY "orders_insert" ON orders FOR INSERT TO authenticated WITH CHECK (true);
DROP POLICY IF EXISTS "orders_update" ON orders;
CREATE POLICY "orders_update" ON orders FOR UPDATE TO authenticated USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS "orders_delete" ON orders;
CREATE POLICY "orders_delete" ON orders FOR DELETE TO authenticated USING (true);

DROP POLICY IF EXISTS "company_info_select" ON company_info;
CREATE POLICY "company_info_select" ON company_info FOR SELECT TO authenticated USING (true);
DROP POLICY IF EXISTS "company_info_insert" ON company_info;
CREATE POLICY "company_info_insert" ON company_info FOR INSERT TO authenticated WITH CHECK (true);
DROP POLICY IF EXISTS "company_info_update" ON company_info;
CREATE POLICY "company_info_update" ON company_info FOR UPDATE TO authenticated USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "employees_select" ON employees;
CREATE POLICY "employees_select" ON employees FOR SELECT TO authenticated USING (true);
DROP POLICY IF EXISTS "employees_insert" ON employees;
CREATE POLICY "employees_insert" ON employees FOR INSERT TO authenticated WITH CHECK (true);
DROP POLICY IF EXISTS "employees_update" ON employees;
CREATE POLICY "employees_update" ON employees FOR UPDATE TO authenticated USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS "employees_delete" ON employees;
CREATE POLICY "employees_delete" ON employees FOR DELETE TO authenticated USING (true);

DROP POLICY IF EXISTS "activity_log_select" ON activity_log;
CREATE POLICY "activity_log_select" ON activity_log FOR SELECT TO authenticated USING (true);
DROP POLICY IF EXISTS "activity_log_insert" ON activity_log;
CREATE POLICY "activity_log_insert" ON activity_log FOR INSERT TO authenticated WITH CHECK (true);

GRANT SELECT, INSERT, UPDATE, DELETE ON app_users TO authenticated, service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON products, customers, invoices, invoice_items, pre_orders, orders, employees TO authenticated, service_role;
GRANT SELECT, INSERT, UPDATE ON company_info TO authenticated, service_role;
GRANT SELECT, INSERT ON activity_log TO authenticated, service_role;
