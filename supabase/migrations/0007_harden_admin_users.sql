-- 0007 harden admin_users: revoke unnecessary base write privileges granted by 0005_grants.sql.
-- Idempotent: safe to re-run after 0006. Execute manually in Supabase SQL Editor.
revoke insert, update, delete on public.admin_users from anon, authenticated;

-- Optional (only if you plan to add non-admin 'editor' users in admin_users):
-- tighten public.is_admin() so only role = 'admin' passes privileged RLS / Edge Function checks.
-- create or replace function public.is_admin() returns boolean
-- language sql security definer set search_path = public stable as
-- $$ select exists(select 1 from public.admin_users where user_id = auth.uid() and role = 'admin') $$;
