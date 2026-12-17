-- The public credential check names the issuing organisation and the holder, so a checker can see
-- whose achievement it is and who vouched for it. Still no evidence, email or phone.
create or replace function public.credential_check(cid uuid) returns jsonb language sql stable security definer set search_path=public as $$
  select jsonb_build_object('id',c.id,'issuer_id',c.issuer_id,'issuer_name',o.name,'subject_id',c.subject_id,'holder_name',p.full_name,'record_id',c.record_id,
    'payload',c.payload,'proof',c.proof,'status',case when c.valid_until<now() then 'Expired' else c.status::text end,
    'issuer_verified',o.status='verified','valid_from',c.valid_from,'valid_until',c.valid_until)
  from credentials c join organisations o on o.id=c.issuer_id left join profiles p on p.id=c.subject_id where c.id=cid
$$;
comment on function public.credential_check(uuid) is 'Returns credential material, issuer name and holder name to anyone holding the random credential UUID; no evidence, email or phone. Treat credential IDs as shareable identifiers.';
