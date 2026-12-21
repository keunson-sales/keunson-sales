-- Applied to Supabase 2026-12-21; existing review page RPC remains unchanged.
set local lock_timeout = '3s';
set local statement_timeout = '20s';
create table public.ks_yogiyo_portal_order_v3 (
 user_id uuid not null references auth.users(id) on delete cascade,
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
 if uid is null or public.store_owner_id() is distinct from uid then raise exception 'REVIEW_ORDER_PERMISSION' using errcode='42501'; end if;
 if p_days is null or jsonb_typeof(p_days) is distinct from 'array' or jsonb_array_length(p_days)>31 then raise exception 'REVIEW_ORDER_FORMAT'; end if;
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

alter table public.ks_v3_collection_status_v1 drop constraint ks_v3_collection_status_v1_task_check, add constraint ks_v3_collection_status_v1_task_check check (task in ('baemin.ads','baemin.reviews','baemin.review_sync','baemin.bid','yogiyo.reviews'));
