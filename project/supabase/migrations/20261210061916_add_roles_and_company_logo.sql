/*
# Restricted staff roles + company logo

1. Modified Tables
- `app_users`: role CHECK widened to allow two new limited roles:
  - `posc`  — POS Cashier: billing and inventory records only.
  - `prorc` — Pre-order Clerk: pre-orders and inventory records only.
  Existing roles (`super_admin`, `office_manager`) unchanged.
- `company_info`: new `logo_url` column (text) for the company logo.

2. Security
- No policy changes: RLS on app_users and company_info is unchanged, and
  role gating stays in the application layer (nav + page guards).
- logo_url is a plain column update; grants on company_info already exist
  for authenticated.

3. Notes
- ALTER the CHECK constraint by dropping and re-adding with the wider list
  (wrapped in a DO block so it is idempotent).
*/

DO $$ BEGIN
  IF EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'app_users_role_check' AND conrelid = 'app_users'::regclass
  ) THEN
    ALTER TABLE app_users DROP CONSTRAINT app_users_role_check;
  END IF;
END $$;

ALTER TABLE app_users ADD CONSTRAINT app_users_role_check
CHECK (role = ANY (ARRAY['super_admin'::text, 'office_manager'::text, 'posc'::text, 'prorc'::text]));

ALTER TABLE company_info ADD COLUMN IF NOT EXISTS logo_url text;
