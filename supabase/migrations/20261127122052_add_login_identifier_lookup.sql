/*
# Add login identifier lookup

1. New Functions
- `lookup_login(identifier text)`: SECURITY DEFINER helper that lets the sign-in
  screen accept either a staff user ID (e.g. "simharana") or an email address.
  It returns the matching active user's email, or NULL if no active user matches.
  Needed because the app_users directory is locked to signed-in users by RLS,
  but the login screen runs before any session exists.

2. Security
- SECURITY DEFINER is required so an anonymous (not-yet-signed-in) visitor can
  resolve their user ID to the email used by Supabase Auth.
- Only returns the email of ACTIVE users; no passwords or other columns exposed.
- EXECUTE revoked from PUBLIC and anon-default, granted to anon + authenticated
  explicitly so only this lookup is possible.
*/

CREATE OR REPLACE FUNCTION public.lookup_login(identifier text)
RETURNS text
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
STABLE
AS $$
  SELECT email
  FROM app_users
  WHERE is_active = true
    AND (lower(user_id) = lower(trim(identifier)) OR lower(email) = lower(trim(identifier)))
  LIMIT 1;
$$;

REVOKE EXECUTE ON FUNCTION public.lookup_login(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.lookup_login(text) TO anon, authenticated;
