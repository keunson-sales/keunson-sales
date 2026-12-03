-- Add the review summary to the first existing live-order page (no separate polling).
-- No data changes. Existing v112/v113 functions are left untouched.
begin;
create or replace function public.ks_live_orders_review_v113(p_day date)
returns jsonb language plpgsql security invoker set search_path=pg_catalog,public as $$
declare u uuid:=auth.uid(); result_rows jsonb; review_count bigint; order_count bigint; unknown_count bigint; source_count bigint;
begin
 if u is null then raise exception 'login required'; end if;
 if p_day is null or not isfinite(p_day) then raise exception 'invalid day'; end if;
 select coalesce(jsonb_agg(to_jsonb(t) order by t.ordered_at,t.channel,t.order_id),'[]'::jsonb) into result_rows
 from (select channel,order_id,ordered_at,gross,discount,paid,tip,region,received_at,discount_known
 from public.printer_orders_v14 where owner_id=u
 and ordered_at >= (p_day::timestamp at time zone 'Asia/Seoul')
 and ordered_at < ((p_day+1)::timestamp at time zone 'Asia/Seoul')
 order by ordered_at,channel,order_id limit 500) t;
 begin
  with classified as (
   select channel,order_id,ordered_at,
    case when order_id is not null and (ordered_at is not null or channel in ('pos','kiosk')) then 'order'
         when order_id is null and ordered_at is null and kind in ('capture','transfer') then 'source'
         else 'unknown' end as category
   from public.order_review_v113 where owner_id=u and status='open'
  )
  select count(*),
   count(distinct (channel,order_id,case when channel in ('pos','kiosk') then null else ordered_at end)) filter(where category='order'),
   count(*) filter(where category='unknown'),count(*) filter(where category='source')
  into review_count,order_count,unknown_count,source_count from classified;
 exception when undefined_table or insufficient_privilege then
  review_count:=null;order_count:=null;unknown_count:=null;source_count:=null;
 end;
 return jsonb_build_object('rows',result_rows,'review_count',review_count,'review_order_count',order_count,'review_unknown_count',unknown_count,'review_source_count',source_count);
end $$;
revoke all on function public.ks_live_orders_review_v113(date) from public,anon;
grant execute on function public.ks_live_orders_review_v113(date) to authenticated;
-- Verify execution as an authenticated, synthetic account with no data.
set local role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000113',true);
select set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-000000000113","role":"authenticated"}',true);
do $$
declare r jsonb;
begin
 r:=public.ks_live_orders_review_v113(date '2026-12-03');
 if r->'rows' is distinct from '[]'::jsonb or r->'review_count' is distinct from '0'::jsonb then raise exception 'live RPC isolation/response test failed'; end if;
 if r->'review_order_count' is distinct from '0'::jsonb or r->'review_unknown_count' is distinct from '0'::jsonb or r->'review_source_count' is distinct from '0'::jsonb then raise exception 'live RPC count test failed'; end if;
end $$;
reset role;
do $$
begin
 if has_function_privilege('anon','public.ks_live_orders_review_v113(date)','EXECUTE') or not has_function_privilege('authenticated','public.ks_live_orders_review_v113(date)','EXECUTE') then raise exception 'live RPC privilege test failed'; end if;
 if to_regprocedure('public.ks_walkin_totals_v112(date,date)') is null or to_regprocedure('public.ks_walkin_review_totals_v113(date,date,uuid,integer)') is null then raise exception 'previous RPC missing'; end if;
end $$;
commit;
select to_regprocedure('public.ks_live_orders_review_v113(date)') is not null as live_rpc_installed,
 has_function_privilege('authenticated','public.ks_live_orders_review_v113(date)','EXECUTE') as authenticated_execute,
 not has_function_privilege('anon','public.ks_live_orders_review_v113(date)','EXECUTE') as anon_blocked,
 to_regprocedure('public.ks_walkin_totals_v112(date,date)') is not null as existing_v112_preserved;
