\set ON_ERROR_STOP on
-- Profile photos (migration 0017): people upload only into their own folder, the profile can only point at
-- its own folder, and a photo is readable exactly when its profile is.
begin;
create function public.av_assert(ok boolean, message text) returns void language plpgsql as $$ begin if ok is distinct from true then raise exception 'FAIL: %',message; end if; raise notice 'PASS: %',message; end $$;
create function public.av_rejects(statement text, message text) returns void language plpgsql as $$ begin begin execute statement; exception when others then raise notice 'PASS: % (%)',message,sqlerrm; return; end; raise exception 'FAIL: % (statement succeeded)',message; end $$;
grant execute on function public.av_assert(boolean,text),public.av_rejects(text,text) to anon,authenticated;
insert into auth.users(id,email,raw_user_meta_data) values
 ('fc000000-0000-4000-8000-000000000001','pub@test.example','{"full_name":"Public Person"}'),
 ('fc000000-0000-4000-8000-000000000002','priv@test.example','{"full_name":"Private Person"}');
update profiles set visibility='public' where id='fc000000-0000-4000-8000-000000000001';
update profiles set visibility='private',discoverable=false where id='fc000000-0000-4000-8000-000000000002';
select av_assert((select public=false and allowed_mime_types=array['image/webp'] from storage.buckets where id='avatars'),'the avatars bucket is private and WebP-only');
select av_rejects($$update profiles set avatar_path='fc000000-0000-4000-8000-000000000002/11111111-1111-4111-8111-111111111111.webp' where id='fc000000-0000-4000-8000-000000000001'$$,'a profile cannot point at someone else''s photo');
select av_rejects($$update profiles set avatar_path='fc000000-0000-4000-8000-000000000001/../x.webp' where id='fc000000-0000-4000-8000-000000000001'$$,'a profile photo path must be a plain generated file name');

set local role authenticated;
select set_config('request.jwt.claim.sub','fc000000-0000-4000-8000-000000000001',true);
insert into storage.objects(bucket_id,name) values('avatars','fc000000-0000-4000-8000-000000000001/11111111-1111-4111-8111-111111111111.webp');
select av_assert(true,'people can upload into their own folder');
select av_rejects($$insert into storage.objects(bucket_id,name) values('avatars','fc000000-0000-4000-8000-000000000002/22222222-2222-4222-8222-222222222222.webp')$$,'nobody can upload into another person''s folder');
update profiles set avatar_path='fc000000-0000-4000-8000-000000000001/11111111-1111-4111-8111-111111111111.webp' where id='fc000000-0000-4000-8000-000000000001';
select av_assert((select avatar_path is not null from profiles where id='fc000000-0000-4000-8000-000000000001'),'people can set their own photo');
select set_config('request.jwt.claim.sub','fc000000-0000-4000-8000-000000000002',true);
insert into storage.objects(bucket_id,name) values('avatars','fc000000-0000-4000-8000-000000000002/22222222-2222-4222-8222-222222222222.webp');
update profiles set avatar_path='fc000000-0000-4000-8000-000000000002/22222222-2222-4222-8222-222222222222.webp' where id='fc000000-0000-4000-8000-000000000002';
delete from storage.objects where name like 'fc000000-0000-4000-8000-000000000001/%';
reset role;
select av_assert((select count(*)=1 from storage.objects where name like 'fc000000-0000-4000-8000-000000000001/%'),'nobody can delete another person''s photo');

set local role anon;
select set_config('request.jwt.claim.sub','',true);
select av_assert((select count(*)=1 from storage.objects where bucket_id='avatars' and name like 'fc000000-0000-4000-8000-000000000001/%'),'visitors can see the photo on a public profile');
select av_assert((select count(*)=0 from storage.objects where bucket_id='avatars' and name like 'fc000000-0000-4000-8000-000000000002/%'),'visitors cannot see the photo on a private profile');
reset role;

set local role authenticated;
select set_config('request.jwt.claim.sub','fc000000-0000-4000-8000-000000000001',true);
select av_assert((select count(*)=0 from storage.objects where bucket_id='avatars' and name like 'fc000000-0000-4000-8000-000000000002/%'),'other signed-in users cannot see a private person''s photo');
select set_config('request.jwt.claim.sub','fc000000-0000-4000-8000-000000000002',true);
select av_assert((select count(*)=1 from storage.objects where bucket_id='avatars' and name like 'fc000000-0000-4000-8000-000000000002/%'),'people always see their own photo');
insert into storage.objects(bucket_id,name) values('avatars','fc000000-0000-4000-8000-000000000002/33333333-3333-4333-8333-333333333333.webp');
select av_assert((select count(*)=2 from storage.objects where bucket_id='avatars' and name like 'fc000000-0000-4000-8000-000000000002/%'),'people see their own old photos too, so replaced photos can be cleaned up');
delete from storage.objects where name like 'fc000000-0000-4000-8000-000000000002/%';
reset role;
select av_assert((select count(*)=0 from storage.objects where name like 'fc000000-0000-4000-8000-000000000002/%'),'people can delete their own photos');
rollback;
