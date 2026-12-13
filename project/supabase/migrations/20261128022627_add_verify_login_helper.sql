/*
# Add password verification helper for fallback sign-in

1. New Functions
- `verify_login(identifier text, password text)`: SECURITY DEFINER helper that
  checks a user ID or email against the stored bcrypt password hash in
  auth.users, combined with the active-staff flag in app_users. Returns the
  matching email when the credentials are valid, or NULL otherwise. Used by the
  server-side sign-in fallback in the manage-users edge function, so staff can
  still sign in even if the standard client sign-in path is blocked.

2. Security
- Reads auth.users.encrypted_password only inside the definer function; no
  hashes are ever returned - only the email of the matching ACTIVE user.
- EXECUTE revoked from PUBLIC, granted to anon + authenticated explicitly.
*/

CREATE OR REPLACE FUNCTION public.verify_login(identifier text, password text)
RETURNS text
LANGUAGE sql
SECURITY DEFINER
SET search_path = public, extensions
STABLE
AS $$
  SELECT u.email
  FROM auth.users u
  JOIN app_users a ON a.id = u.id
  WHERE a.is_active = true
    AND (lower(a.user_id) = lower(trim(identifier)) OR lower(u.email) = lower(trim(identifier)))
    AND u.encrypted_password::text = extensions.crypt(password, u.encrypted_password::text)
  LIMIT 1;
$$;

REVOKE EXECUTE ON FUNCTION public.verify_login(text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.verify_login(text, text) TO anon, authenticated;
