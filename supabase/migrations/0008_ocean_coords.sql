-- 0008 ocean coords: the home-page sea coordinates become a site_settings row, so they can be changed
-- from the admin panel (网站设置 → 首页配置 → 海洋坐标) without rebuilding or deploying the site.
-- Idempotent: safe to re-run. Execute manually in Supabase SQL Editor, after 0007.

-- Stored shape (decimal degrees):
--   key   = 'ocean_coords'
--   value = {"latitude": 28.6833, "longitude": 115.8167}
-- The primary key on `key` means there is exactly one valid configuration.

-- Total validator: never raises, returns false for anything that is not two in-range numbers.
-- Inputs are the two numbers typed in the admin panel, or whatever a direct API call sends.
create or replace function public.is_valid_ocean_coords(v jsonb)
returns boolean language sql immutable set search_path = pg_catalog as $$
  select coalesce(
    jsonb_typeof(v) = 'object'
    and jsonb_typeof(v->'latitude') = 'number'
    and jsonb_typeof(v->'longitude') = 'number'
    and (v->>'latitude')::numeric between -90 and 90
    and (v->>'longitude')::numeric between -180 and 180,
    false)
$$;
-- Only roles that can write site_settings need to run it (authenticated = admin writes, gated by RLS).
revoke all on function public.is_valid_ocean_coords(jsonb) from public, anon;
grant execute on function public.is_valid_ocean_coords(jsonb) to authenticated;

-- The database itself rejects out-of-range or malformed coordinates, whichever client writes them.
-- Other settings keys are not affected. No RLS policy or grant is changed by this migration:
--   read  : settings_public_read   (anon, authenticated)          -> visitors can read
--   write : site_settings_admin_write (authenticated + is_admin()) -> only admins can change
alter table public.site_settings drop constraint if exists site_settings_ocean_coords_valid;
alter table public.site_settings
  add constraint site_settings_ocean_coords_valid
  check (key <> 'ocean_coords' or public.is_valid_ocean_coords(value));

-- Seed the coordinates the home page shows today, so there is a valid config from the start.
-- Does not overwrite an existing row.
insert into public.site_settings (key, value) values
  ('ocean_coords', '{"latitude": 28.6833, "longitude": 115.8167}'::jsonb)
on conflict (key) do nothing;
