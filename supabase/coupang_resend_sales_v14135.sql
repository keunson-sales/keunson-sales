-- V14.135: linked Coupang resend is internal product sales, not customer payment or estimated settlement.
alter table public.coupang_resends_v14134 add column if not exists resend_order_id text;
alter table public.coupang_resends_v14134 add constraint resend_order_id_v14135_check check(resend_order_id is null or resend_order_id ~ '^[A-Za-z0-9:-]{1,80}$');
create or replace view public.coupang_resend_details_v14135 with (security_invoker=true) as
select c.owner_id,c.review_key,c.occurred_at,c.original_order_id,c.original_ordered_at,c.status,c.actual_amount,c.deposit_date,c.resend_order_id,
 o.gross::bigint as reference_gross,o.items,
 case when c.status in ('approved','settled') and o.gross>0 and not exists(
 select 1 from public.order_recooks_v14102 r where r.owner_id=c.owner_id and r.channel='coupang' and r.original_order_id=c.original_order_id and r.original_ordered_at=c.original_ordered_at and r.burden='platform' and r.status in ('approved','settled')
 ) then o.gross::bigint else 0::bigint end as recognized_gross
from public.coupang_resends_v14134 c left join public.printer_orders_v14 o
on o.owner_id=c.owner_id and o.channel='coupang' and o.order_id=c.original_order_id and o.ordered_at=c.original_ordered_at;
revoke all on public.coupang_resend_details_v14135 from public,anon,authenticated;
grant select on public.coupang_resend_details_v14135 to authenticated;
create or replace view public.order_recooks_combined_v14135 with (security_invoker=true) as
select owner_id,id::text as id,channel,original_order_id,original_ordered_at,order_id,ordered_at,gross,items,burden,status,reason,actual_amount,deposit_date
from public.order_recooks_v14102
union all
select owner_id,'resend:'||review_key,'coupang',original_order_id,original_ordered_at,
coalesce(resend_order_id,original_order_id||'-재발송-'||left(review_key,8)),occurred_at,reference_gross,items,'platform',status,'쿠팡이츠 음식 미수령·재발송',actual_amount,deposit_date
from public.coupang_resend_details_v14135
where reference_gross>0 and (recognized_gross>0 or status='rejected');
revoke all on public.order_recooks_combined_v14135 from public,anon,authenticated;
grant select on public.order_recooks_combined_v14135 to authenticated;
-- Reject a second active legacy recook for an already linked active resend.
do $m$
declare olddef text; newdef text;
begin
 olddef:=pg_get_functiondef('public.ks_recook_v14102(uuid,text,text,text,timestamptz,text,text,bigint,date)'::regprocedure);
 newdef:=replace(olddef,'select count(*)+1 into n from public.order_recooks_v14102', 'if p_channel=''coupang'' and p_burden=''platform'' and exists(select 1 from public.coupang_resends_v14134 c where c.owner_id=u and c.original_order_id=p_order_id and c.original_ordered_at=p_ordered_at and c.status in (''approved'',''settled'')) then raise exception ''이미 쿠팡 재발송 관리 중인 원주문입니다.''; end if; select count(*)+1 into n from public.order_recooks_v14102');
 if olddef=newdef then raise exception 'legacy recook guard anchor missing';end if;
 execute newdef;
end $m$;
notify pgrst,'reload schema';