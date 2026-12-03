-- Apply only after order_review_v113.sql and verification of the existing v112 function.
begin;
create or replace function public.ks_walkin_review_totals_v113(p_from date,p_to date,p_owner uuid,p_offset integer default 0)
returns jsonb language plpgsql security invoker set search_path=pg_catalog,public as $$
declare result_rows jsonb; review_count bigint; order_count bigint; unknown_count bigint; source_count bigint;
begin
 if auth.uid() is null then raise exception 'login required'; end if;
 if p_from is null or p_to is null or p_from>p_to or p_offset is null or p_offset<0 or p_offset>=100000 then raise exception 'invalid range'; end if;
 -- Same totals function as the existing web application; no sales mutation.
 select coalesce(jsonb_agg(to_jsonb(t) order by t.sale_date),'[]'::jsonb) into result_rows
 from (select * from public.ks_walkin_totals_v112(p_from,p_to) order by sale_date limit 500 offset p_offset) t;
 if p_offset=0 and p_owner=auth.uid() then
  begin
   -- Keep the legacy record count; count identified orders only once.
   -- POS/kiosk IDs already contain a business date; delivery IDs can repeat over time.
   with classified as (
    select channel,order_id,ordered_at,
     case when order_id is not null and (ordered_at is not null or channel in ('pos','kiosk')) then 'order'
          when order_id is null and ordered_at is null and kind in ('capture','transfer') then 'source'
          else 'unknown' end as category
    from public.order_review_v113 where owner_id=auth.uid() and status='open'
   )
   select count(*),
    count(distinct (channel,order_id,case when channel in ('pos','kiosk') then null else ordered_at end)) filter(where category='order'),
    count(*) filter(where category='unknown'),count(*) filter(where category='source')
   into review_count,order_count,unknown_count,source_count from classified;
  exception when undefined_table or insufficient_privilege then review_count:=null;order_count:=null;unknown_count:=null;source_count:=null;
  end;
 end if;
 return jsonb_build_object('rows',result_rows,'review_count',review_count,'review_order_count',order_count,'review_unknown_count',unknown_count,'review_source_count',source_count);
end $$;
revoke all on function public.ks_walkin_review_totals_v113(date,date,uuid,integer) from public,anon;
grant execute on function public.ks_walkin_review_totals_v113(date,date,uuid,integer) to authenticated;
commit;
