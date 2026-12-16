-- Owner-only, platform-specific claim. The existing multi-platform queue remains unchanged.
create or replace function public.ks_claim_coupang_mobile_review_job_v1(p_device uuid)
returns setof public.ks_mobile_review_jobs_v1
language plpgsql
security invoker
set search_path to 'pg_catalog','public'
as $function$
declare u uuid:=auth.uid();
begin
 if u is null or u is distinct from public.store_owner_id() or p_device is null then raise exception 'owner required'; end if;
 perform pg_advisory_xact_lock(hashtextextended(u::text||':mobile-reviews',0));
 if not exists(select 1 from public.ks_pc_transfer_pilot_v1 where device_id=p_device and enabled and owner_id=u and heartbeat_at>=now()-interval '10 minutes') then raise exception 'enabled PC required'; end if;
 if exists(select 1 from public.ks_mobile_review_jobs_v1 where user_id=u and state='running') then return; end if;
 return query update public.ks_mobile_review_jobs_v1 j set state='running',device_id=p_device,started_at=now()
 where j.request_id=(select q.request_id from public.ks_mobile_review_jobs_v1 q where q.user_id=u and q.platform='coupang' and q.approved and q.action='register' and q.state='pending' and q.expires_at>now() order by q.created_at limit 1 for update skip locked)
 and j.user_id=u and j.platform='coupang' and j.state='pending' returning j.*;
end $function$;
revoke execute on function public.ks_claim_coupang_mobile_review_job_v1(uuid) from public,anon;
grant execute on function public.ks_claim_coupang_mobile_review_job_v1(uuid) to authenticated;
