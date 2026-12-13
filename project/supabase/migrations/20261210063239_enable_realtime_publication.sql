/*
# Enable realtime broadcast for live multi-device sync

1. Purpose
- The app pages subscribe to database changes (Supabase Realtime) so that a
  record added on one device (desktop web or mobile web) appears immediately
  on every other signed-in device without a manual refresh.

2. Changes
- Adds every public app table to the `supabase_realtime` publication. This is
  the switch that lets Realtime deliver INSERT/UPDATE/DELETE events for them.
- No columns, rows, or policies are changed. Realtime respects RLS: only
  signed-in users who can already see a row receive its events.

3. Security
- No policy changes. Tables remain protected by their existing row level
  security policies; the publication only controls event delivery.
*/

DO $$
DECLARE
  t text;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'products', 'product_categories', 'customers', 'invoices', 'invoice_items',
    'pre_orders', 'orders', 'stalls', 'stall_stock', 'stall_sales',
    'vendors', 'raw_imports', 'vendor_price_quotes', 'manufacturing_batches',
    'transactions', 'company_info', 'app_users', 'activity_log', 'employees'
  ]
  LOOP
    EXECUTE format('ALTER PUBLICATION supabase_realtime ADD TABLE public.%I', t);
  END LOOP;
EXCEPTION
  WHEN duplicate_object THEN
    NULL; -- table already in the publication; safe to re-run
END $$;
