-- Staging candidate only. Do not deploy before live portal verification.
begin;
create table public.ks_yogiyo_portal_order_v3 (
 user_id uuid not null,
 review_day date not null,
 ordered_ids text[] not null check(cardinality(ordered_ids) between 1 and 1000),
 observed_at timestamptz not null default now(),
 primary key(user_id,review_day)
);
alter table public.ks_yogiyo_portal_order_v3 enable row level security;
revoke all on public.ks_yogiyo_portal_order_v3 from public,anon,authenticated;
grant select,insert,update on public.ks_yogiyo_portal_order_v3 to authenticated;
create policy yg_order_read on public.ks_yogiyo_portal_order_v3 for select to authenticated using(user_id=(select public.store_owner_id()));
create policy yg_order_insert on public.ks_yogiyo_portal_order_v3 for insert to authenticated with check(user_id=(select auth.uid()) and user_id=(select public.store_owner_id()));
create policy yg_order_update on public.ks_yogiyo_portal_order_v3 for update to authenticated using(user_id=(select auth.uid()) and user_id=(select public.store_owner_id())) with check(user_id=(select auth.uid()) and user_id=(select public.store_owner_id()));
create function public.ks_yogiyo_save_order_v3(p_days jsonb) returns jsonb language plpgsql security invoker set search_path=pg_catalog,public as $$
declare uid uuid:=auth.uid(); item jsonb; d date; ids text[]; actual text[]; saved int:=0; skipped int:=0;
begin
 if uid is null or public.store_owner_id() is distinct from uid then raise exception 'REVIEW_ORDER_PERMISSION'; end if;
 if jsonb_typeof(p_days) is distinct from 'array' or jsonb_array_length(p_days)>31 then raise exception 'REVIEW_ORDER_FORMAT'; end if;
 for item in select value from jsonb_array_elements(p_days) loop
  if jsonb_typeof(item->'ids') is distinct from 'array' or jsonb_array_length(item->'ids') not between 1 and 1000 or coalesce(item->>'day','') !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' then raise exception 'REVIEW_ORDER_FORMAT'; end if;
  d:=(item->>'day')::date;
  if d>(now() at time zone 'Asia/Seoul')::date then raise exception 'REVIEW_ORDER_DATE'; end if;
  select array_agg(value order by ordinality) into ids from jsonb_array_elements_text(item->'ids') with ordinality;
  if exists(select 1 from unnest(ids) x where x is null or x !~ '^[0-9]{5,20}$') or (select count(distinct x) from unnest(ids) x)<>cardinality(ids) then raise exception 'REVIEW_ORDER_DUPLICATE'; end if;
  select array_agg(review_id) into actual from public.store_yogiyo_reviews where user_id=uid and review_date=d;
  if actual is null or cardinality(actual)<>cardinality(ids) or not(actual<@ids and ids<@actual) then skipped:=skipped+1;continue;end if;
  insert into public.ks_yogiyo_portal_order_v3(user_id,review_day,ordered_ids) values(uid,d,ids) on conflict(user_id,review_day) do update set ordered_ids=excluded.ordered_ids,observed_at=now() where ks_yogiyo_portal_order_v3.ordered_ids is distinct from excluded.ordered_ids;
  saved:=saved+1;
 end loop;
 return jsonb_build_object('saved',saved,'skipped',skipped);
end $$;
revoke all on function public.ks_yogiyo_save_order_v3(jsonb) from public,anon,authenticated;
grant execute on function public.ks_yogiyo_save_order_v3(jsonb) to authenticated;
CREATE OR REPLACE FUNCTION public.ks_yogiyo_page_v14189(p_filter text DEFAULT 'all'::text, p_search text DEFAULT ''::text, p_offset integer DEFAULT 0)
 RETURNS jsonb
 LANGUAGE sql
 STABLE
 SET search_path TO 'pg_catalog', 'public'
AS $function$
with base as materialized (
 select r.*, case when o.ordered_ids is not null and (select count(*) from public.store_yogiyo_reviews y where y.user_id=r.user_id and y.review_date=r.review_date)=cardinality(o.ordered_ids) and not exists(select 1 from public.store_yogiyo_reviews y where y.user_id=r.user_id and y.review_date=r.review_date and not(y.review_id=any(o.ordered_ids))) then array_position(o.ordered_ids,r.review_id) end as portal_position, (r.reply_status='unknown' or jsonb_array_length(r.warnings)>0 or (r.reply_status='unanswered' and (coalesce(r.rating,0)<=3 or r.review_text ~ '불만|실망|환불|누락|이물|불친절|배탈|상했|차갑|식었|눅눅|딱딱|질기|질겨|배달.*늦|맛없|맛 없|아쉽|별로|오배송|덜 익|안 익'))) as needs_check
 from public.store_yogiyo_reviews r left join public.ks_yogiyo_portal_order_v3 o on o.user_id=r.user_id and o.review_day=r.review_date where r.user_id=(select public.store_owner_id())
), filtered as (
 select * from base where (case p_filter when 'unanswered' then reply_status='unanswered' when 'answered' then reply_status='answered' when 'check' then needs_check else true end) and strpos(lower(nickname||' '||review_text||' '||review_id),lower(coalesce(p_search,'')))>0
), paged as (
 select review_id,review_date,nickname,rating,review_text,menu,photo_count,reply_status,reply_text,reply_date,warnings,needs_check,portal_position from filtered order by review_date desc nulls last,portal_position asc nulls last,review_id desc offset greatest(0,coalesce(p_offset,0)) limit 50
)
select jsonb_build_object('stats',(select jsonb_build_object('total',count(*),'pending',count(*) filter(where reply_status='unanswered'),'answered',count(*) filter(where reply_status='answered'),'check',count(*) filter(where needs_check),'rating',avg(rating)) from base),'matching',(select count(*) from filtered),'rows',coalesce((select jsonb_agg(to_jsonb(p)-'portal_position' order by review_date desc nulls last,portal_position asc nulls last,review_id desc) from paged p),'[]'::jsonb));
$function$;
commit;
