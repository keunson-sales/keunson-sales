-- R9: only an already authenticated V2 device may enter this private helper.
create or replace function ks_v2_private.mobile_reply_r9(u uuid, dev uuid, op text, data jsonb)
returns jsonb language plpgsql set search_path='' as $r9$
declare j public.ks_mobile_review_jobs_v1%rowtype; inp jsonb; x jsonb; r public.store_coupang_reviews%rowtype; res jsonb; n integer:=0; ids text[]:=array[]::text[]; v text; st text; expected integer;
begin
 if not exists(select 1 from public.ks_pc_transfer_pilot_v1 p where p.owner_id=u and p.device_id=dev and p.enabled) then raise exception 'DEVICE_DISABLED' using errcode='42501'; end if;
 if op='claimReview' then
  perform pg_advisory_xact_lock(hashtextextended(u::text||':mobile-reviews',0));
  if not exists(select 1 from public.ks_pc_transfer_pilot_v1 p where p.owner_id=u and p.device_id=dev and p.enabled and p.heartbeat_at>=now()-interval '10 minutes') then raise exception 'DEVICE_AUTH_REQUIRED' using errcode='42501'; end if;
  if exists(select 1 from public.ks_mobile_review_jobs_v1 q where q.user_id=u and q.state='running') then return 'null'::jsonb;end if;
  update public.ks_mobile_review_jobs_v1 q set state='running',device_id=dev,started_at=now()
  where q.request_id=(select k.request_id from public.ks_mobile_review_jobs_v1 k where k.user_id=u and k.platform='coupang' and k.action='register' and k.approved and k.state='pending' and k.expires_at>now()
    and not exists(select 1 from public.ks_mobile_review_jobs_v1 z where z.user_id=u and z.platform='coupang' and z.state='uncertain' and exists(select 1 from jsonb_array_elements(z.items) a join jsonb_array_elements(k.items) b on a->>'id'=b->>'id'))
    order by k.created_at limit 1 for update skip locked)
   and q.user_id=u and q.platform='coupang' and q.state='pending' returning q.* into j;
  if not found then return 'null'::jsonb;end if;
  return to_jsonb(j);
 end if;
 if op='runningReview' then
  select * into j from public.ks_mobile_review_jobs_v1 q where q.user_id=u and q.device_id=dev and q.platform='coupang' and q.action='register' and q.approved and q.state='running' order by q.started_at limit 1;
  if not found then return 'null'::jsonb;end if;
  return to_jsonb(j);
 end if;
 if op not in ('verifyReviewJob','reviewState','reviewResult','finishReview') then raise exception 'DEVICE_OPERATION_DENIED' using errcode='42501';end if;
 inp:=data->'job';
 if jsonb_typeof(inp) is distinct from 'object' or inp->>'platform' is distinct from 'coupang' or inp->'approved' is distinct from 'true'::jsonb then raise exception 'APPROVAL_UNVERIFIED' using errcode='42501';end if;
 select * into j from public.ks_mobile_review_jobs_v1 q where q.request_id=(inp->>'request_id')::uuid and q.user_id=u and q.platform='coupang' and q.action='register' and q.approved and q.device_id=dev for update;
 if not found or j.items is distinct from inp->'items' then raise exception 'APPROVAL_UNVERIFIED' using errcode='42501';end if;
 if op='reviewState' then return jsonb_build_object('state',j.state,'result',j.result);end if;
 if j.state<>'running' then raise exception 'APPROVAL_UNVERIFIED' using errcode='42501';end if;
 if op='verifyReviewJob' then
  if j.expires_at<=now() or exists(select 1 from jsonb_array_elements(j.items) a left join public.store_coupang_reviews b on b.user_id=u and b.review_key=a->>'id' where b.review_key is null or b.reply_approved is distinct from true or b.reply_status is distinct from 'unanswered' or b.reply_draft is distinct from a->>'text') then raise exception 'DRAFT_UNVERIFIED' using errcode='42501';end if;
  return 'true'::jsonb;
 end if;
 if op='reviewResult' then
  if jsonb_typeof(data->'verified') is distinct from 'array' or jsonb_array_length(data->'verified')>jsonb_array_length(j.items) then raise exception 'REPLY_RESPONSE_UNVERIFIED';end if;
  for x in select value from jsonb_array_elements(data->'verified') loop
   v:=x->>'id';
   if v is null or v=any(ids) or not exists(select 1 from jsonb_array_elements(j.items) a where a->>'id'=v and a->>'text'=x->>'text') then raise exception 'APPROVAL_UNVERIFIED' using errcode='42501';end if;
   ids:=array_append(ids,v);
   select * into r from public.store_coupang_reviews b where b.user_id=u and b.review_key=v for update;
   if not found then raise exception 'REPLY_DB_CONFLICT';end if;
   if r.reply_status in ('candidate','answered') and r.reply_candidate=x->>'text' then n:=n+1;continue;end if;
   if r.reply_status is distinct from 'unanswered' or r.reply_approved is distinct from true or r.reply_draft is distinct from x->>'text' then raise exception 'REPLY_DB_CONFLICT';end if;
   update public.store_coupang_reviews b set reply_status='candidate',reply_candidate=x->>'text',reply_approved=false,updated_at=now() where b.user_id=u and b.review_key=v and b.reply_draft=x->>'text' and b.reply_status='unanswered' and b.reply_approved;
   if not found then raise exception 'REPLY_DB_VERIFY_FAILED';end if;
   n:=n+1;
  end loop;
  return to_jsonb(n);
 end if;
 st:=data->>'state';res:=data->'result';expected:=jsonb_array_length(j.items);
 if st is null or st not in ('done','failed','uncertain') or jsonb_typeof(res) is distinct from 'object' or octet_length(res::text)>24000 or coalesce(res->>'count','') !~ '^[0-9]{1,2}$' or res->>'requested' is distinct from expected::text or coalesce(res->>'code','') !~ '^[A-Z_0-9]{1,80}$' then raise exception 'REPLY_FINISH_UNVERIFIED';end if;
 n:=(res->>'count')::integer;
 if n>expected or (st='done' and n<>expected) then raise exception 'REPLY_FINISH_UNVERIFIED';end if;
 if n>0 or res ? 'verified_ids' then
  if jsonb_typeof(res->'verified_ids') is distinct from 'array' or jsonb_array_length(res->'verified_ids')<>n then raise exception 'REPLY_FINISH_UNVERIFIED';end if;
  for v in select value from jsonb_array_elements_text(res->'verified_ids') loop
   if v is null or v=any(ids) or not exists(select 1 from jsonb_array_elements(j.items) a join public.store_coupang_reviews b on b.user_id=u and b.review_key=a->>'id' where a->>'id'=v and b.reply_status in ('candidate','answered') and b.reply_candidate=a->>'text') then raise exception 'REPLY_FINISH_UNVERIFIED';end if;
   ids:=array_append(ids,v);
  end loop;
 end if;
 update public.ks_mobile_review_jobs_v1 q set state=st,finished_at=now(),result=res where q.request_id=j.request_id and q.user_id=u and q.device_id=dev and q.state='running';
 if not found then raise exception 'REPLY_FINISH_UNVERIFIED';end if;
 return 'true'::jsonb;
end $r9$;
revoke all on function ks_v2_private.mobile_reply_r9(uuid,uuid,text,jsonb) from public,anon,authenticated,service_role;
-- Reuse original token validation; never add a public unauthenticated route.
do $migration$
declare olddef text; needle text:=' raise exception ''DEVICE_OPERATION_DENIED'' using errcode=''42501'';'; branch text:=' if p_op in (''claimReview'',''runningReview'',''verifyReviewJob'',''reviewState'',''reviewResult'',''finishReview'') then return ks_v2_private.mobile_reply_r9(u,p_device,p_op,p_data);end if;'||chr(10);
begin
 olddef:=pg_get_functiondef('ks_v2_private.call_device(uuid,text,text,jsonb)'::regprocedure);
 if position('ks_v2_private.mobile_reply_r9(u,p_device,p_op,p_data)' in olddef)>0 then return;end if;
 if (length(olddef)-length(replace(olddef,needle,'')))/length(needle)<>1 or position('d.token_hash=encode(sha256(convert_to(p_token,''UTF8'')),''hex'')' in olddef)=0 or position('if not rowdata.enabled' in olddef)=0 then raise exception 'R9_AUTH_BASE_MISMATCH';end if;
 execute replace(olddef,needle,branch||needle);
end $migration$;
-- Reject invalid device tokens before touching any request.
do $verify$
begin
 if has_function_privilege('anon','ks_v2_private.mobile_reply_r9(uuid,uuid,text,jsonb)','execute') or has_function_privilege('authenticated','ks_v2_private.mobile_reply_r9(uuid,uuid,text,jsonb)','execute') then raise exception 'R9_PRIVATE_GRANT_INVALID';end if;
 begin
  perform public.ks_v2_coupang_device_v1('00000000-0000-0000-0000-000000000000'::uuid,repeat('0',64),'claimReview','{}'::jsonb);
  raise exception 'R9_INVALID_TOKEN_ACCEPTED';
 exception when insufficient_privilege then null;
 end;
end $verify$;
