-- 0006 songs: global music-player tracks + the audio storage bucket used by /admin 「音乐」.
-- Idempotent: safe to re-run. Execute after 0005.

create table if not exists public.songs (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  artist text not null default '',
  audio_url text not null,
  cover_url text,
  sort int not null default 0,
  is_visible boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_songs_visible on public.songs (is_visible, sort);

drop trigger if exists set_updated_at on public.songs;
create trigger set_updated_at before update on public.songs
for each row execute function public.set_updated_at();

alter table public.songs enable row level security;

-- Public visitors may only see visible songs; the admin can see/manage all.
drop policy if exists songs_public_read on public.songs;
create policy songs_public_read on public.songs for select to anon, authenticated
  using (is_visible);

drop policy if exists songs_admin_read on public.songs;
create policy songs_admin_read on public.songs for select to authenticated
  using (public.is_admin());

drop policy if exists songs_admin_write on public.songs;
create policy songs_admin_write on public.songs for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

grant select on public.songs to anon, authenticated;
grant insert, update, delete on public.songs to authenticated;

-- New public-read Storage bucket for audio uploads (admin-only writes, 20 MB limit).
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('music', 'music', true, 20971520, '{audio/mpeg,audio/mp3,audio/mp4,audio/x-m4a,audio/aac,audio/ogg,audio/wav,audio/x-wav,audio/flac,audio/x-flac,audio/webm}')
on conflict (id) do update set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists storage_music_public_read on storage.objects;
create policy storage_music_public_read on storage.objects for select to anon, authenticated
  using (bucket_id = 'music');

drop policy if exists storage_music_admin_insert on storage.objects;
create policy storage_music_admin_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'music' and public.is_admin());

drop policy if exists storage_music_admin_update on storage.objects;
create policy storage_music_admin_update on storage.objects for update to authenticated
  using (bucket_id = 'music' and public.is_admin());

drop policy if exists storage_music_admin_delete on storage.objects;
create policy storage_music_admin_delete on storage.objects for delete to authenticated
  using (bucket_id = 'music' and public.is_admin());
