-- 0003 Storage: public-read buckets, admin-only write, type/size limits.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values
  ('covers', 'covers', true, 2097152, '{image/jpeg,image/png,image/webp}'),
  ('avatars', 'avatars', true, 1048576, '{image/jpeg,image/png,image/webp}'),
  ('post-images', 'post-images', true, 2097152, '{image/jpeg,image/png,image/webp}')
on conflict (id) do nothing;

drop policy if exists storage_public_read on storage.objects;
create policy storage_public_read on storage.objects for select to anon, authenticated
  using (bucket_id in ('covers','avatars','post-images'));
drop policy if exists storage_admin_write on storage.objects;
create policy storage_admin_write on storage.objects for insert to authenticated
  with check (bucket_id in ('covers','avatars','post-images') and public.is_admin());
drop policy if exists storage_admin_update on storage.objects;
create policy storage_admin_update on storage.objects for update to authenticated
  using (bucket_id in ('covers','avatars','post-images') and public.is_admin());
drop policy if exists storage_admin_delete on storage.objects;
create policy storage_admin_delete on storage.objects for delete to authenticated
  using (bucket_id in ('covers','avatars','post-images') and public.is_admin());