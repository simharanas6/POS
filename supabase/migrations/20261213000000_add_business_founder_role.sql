/*
# Add business_founder role

1. Modified Tables
- `app_users`: role CHECK widened to allow `business_founder` alongside
  `super_admin`, `office_manager`, `posc`, and `prorc`.

2. Security
- No RLS policy changes needed: `business_founder` can view all records
  (matching `authenticated` SELECT policies) and cannot modify `app_users`
  (restricted to `super_admin` via RLS), while application guards enforce
  read-only access on Company details and Product category management.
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
CHECK (role = ANY (ARRAY['super_admin'::text, 'business_founder'::text, 'office_manager'::text, 'posc'::text, 'prorc'::text]));
