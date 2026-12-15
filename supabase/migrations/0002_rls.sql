-- 0002 RLS: public read of published/visible only; admin write via is_admin().
alter table public.admin_users enable row level security;
alter table public.profiles enable row level security;
alter table public.categories enable row level security;
alter table public.tags enable row level security;
alter table public.projects enable row level security;
alter table public.skills enable row level security;
alter table public.experiences enable row level security;
alter table public.posts enable row level security;
alter table public.post_tags enable row level security;
alter table public.friends enable row level security;
alter table public.site_settings enable row level security;
alter table public.site_builds enable row level security;

-- admin_users: readable by admins; writes only via service_role (no authenticated write policy).
drop policy if exists admin_users_select on public.admin_users;
create policy admin_users_select on public.admin_users for select to authenticated using (public.is_admin());

-- public read
drop policy if exists profiles_public_read on public.profiles;
create policy profiles_public_read on public.profiles for select to anon, authenticated using (true);
drop policy if exists categories_public_read on public.categories;
create policy categories_public_read on public.categories for select to anon, authenticated using (true);
drop policy if exists tags_public_read on public.tags;
create policy tags_public_read on public.tags for select to anon, authenticated using (true);
drop policy if exists skills_public_read on public.skills;
create policy skills_public_read on public.skills for select to anon, authenticated using (true);
drop policy if exists experiences_public_read on public.experiences;
create policy experiences_public_read on public.experiences for select to anon, authenticated using (true);
drop policy if exists settings_public_read on public.site_settings;
create policy settings_public_read on public.site_settings for select to anon, authenticated using (true);
drop policy if exists projects_public_read on public.projects;
create policy projects_public_read on public.projects for select to anon, authenticated using (status = 'published');
drop policy if exists posts_public_read on public.posts;
create policy posts_public_read on public.posts for select to anon, authenticated using (status = 'published');
drop policy if exists post_tags_public_read on public.post_tags;
create policy post_tags_public_read on public.post_tags for select to anon, authenticated
  using (exists(select 1 from public.posts p where p.id = post_id and p.status = 'published'));
drop policy if exists friends_public_read on public.friends;
create policy friends_public_read on public.friends for select to anon, authenticated using (is_visible);

-- admin write (insert/update/delete) on content tables
do $$
declare t text;
begin
  foreach t in array array['profiles','categories','tags','projects','skills','experiences','posts','post_tags','friends','site_settings']
  loop
    execute format('drop policy if exists %I_admin_write on public.%I', t, t);
    execute format('create policy %I_admin_write on public.%I for all to authenticated using (public.is_admin()) with check (public.is_admin())', t, t);
  end loop;
end $$;

-- admin read of non-public rows (drafts etc.)
do $$
declare t text;
begin
  foreach t in array array['projects','posts','friends']
  loop
    execute format('drop policy if exists %I_admin_read on public.%I', t, t);
    execute format('create policy %I_admin_read on public.%I for select to authenticated using (public.is_admin())', t, t);
  end loop;
end $$;

-- site_builds: admin only
drop policy if exists builds_admin_all on public.site_builds;
create policy builds_admin_all on public.site_builds for all to authenticated using (public.is_admin()) with check (public.is_admin());