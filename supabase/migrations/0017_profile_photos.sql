-- Profile photos. The server re-encodes every upload to a 512×512 WebP (no camera metadata) and
-- stores it at avatars/<user id>/<random>.webp. A photo is readable exactly when its profile is:
-- the select policy looks the path up in profiles under the caller's own row-level security.
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
  values('avatars','avatars',false,1048576,array['image/webp'])
  on conflict (id) do update set public=false,file_size_limit=1048576,allowed_mime_types=array['image/webp'];

alter table public.profiles drop constraint if exists profiles_avatar_path_own;
alter table public.profiles add constraint profiles_avatar_path_own
  check (avatar_path is null or avatar_path ~ ('^'||id::text||'/[0-9a-f-]{36}\.webp$'));

drop policy if exists avatar_upload_own on storage.objects;
create policy avatar_upload_own on storage.objects for insert to authenticated
  with check(bucket_id='avatars' and (storage.foldername(name))[1]=auth.uid()::text);
drop policy if exists avatar_delete_own on storage.objects;
create policy avatar_delete_own on storage.objects for delete to authenticated
  using(bucket_id='avatars' and (storage.foldername(name))[1]=auth.uid()::text);
drop policy if exists avatar_read_visible on storage.objects;
create policy avatar_read_visible on storage.objects for select to anon, authenticated
-- Owners always see their own folder, so a replaced or removed photo can still be deleted from storage.
  using(bucket_id='avatars' and ((storage.foldername(name))[1]=(select auth.uid())::text
    or exists(select 1 from public.profiles p where p.avatar_path=storage.objects.name)));
