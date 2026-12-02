-- V14.64: Separate approved compensation from actual payment.
-- Existing compensation records, orders, settlements and sales remain untouched.
begin;
alter table public.order_compensations_v1458 drop constraint if exists order_compensations_v1458_status_check;
alter table public.order_compensations_v1458 add constraint order_compensations_v1458_status_check check(status in ('pending','appeal','approved','settled','rejected'));
create or replace function public.ks_compensation_v1458(
 p_channel text, p_order_id text, p_ordered_at timestamptz,
 p_action text, p_reason text default null, p_amount bigint default null, p_deposit_date date default null
) returns jsonb language plpgsql security definer set search_path=pg_catalog,public as $$
declare
 u uuid:=auth.uid(); r public.printer_orders_v14%rowtype;
 c public.order_compensations_v1458%rowtype;
 a public.printer_adjustments_v16%rowtype;
 d date; k bigint; e uuid; rate numeric;
 v_status text; v_reason text;
begin
 if u is null or u is distinct from public.store_owner_id() or lower(coalesce(auth.jwt()->>'email',''))<>'fcorea@naver.com' then
  raise exception '관리자만 보전 처리를 할 수 있습니다.';
 end if;
 if p_channel is null or p_action is null or p_channel not in ('baemin','coupang') or p_action not in ('pending','appeal','approve','settle','reject') then raise exception '처리 유형 확인 필요'; end if;
 select * into r from public.printer_orders_v14 where owner_id=u and channel=p_channel and order_id=p_order_id and ordered_at=p_ordered_at for update;
 if not found then raise exception '원본 수집 주문 없음'; end if;
 d:=(r.ordered_at at time zone 'Asia/Seoul')::date;
 if d<date '2026-12-01' then raise exception '12월 1일 이전 매출은 변경하지 않습니다.'; end if;
 -- Manual/confirmed daily sales take precedence in current application. Never guess inclusion.
 if exists(select 1 from public.daily_sales where user_id=u and sale_date=d and channel=p_channel) then
  raise exception '확정 일별 매출이 존재합니다. 주문이 포함되었는지 확인 후 별도 처리해야 합니다.';
 end if;
 select * into c from public.order_compensations_v1458 where owner_id=u and channel=p_channel and order_id=p_order_id and ordered_at=p_ordered_at for update;
 select * into a from public.printer_adjustments_v16 where owner_id=u and channel=p_channel and order_id=p_order_id and ordered_at=p_ordered_at order by id desc limit 1;
 if c.status in ('settled','rejected') then raise exception '이미 최종 처리된 주문입니다.'; end if;
 if c.status is not null and a.id is distinct from c.adjustment_id then raise exception '등록 후 별도 주문 수정이 있습니다. 매출 상태를 확인하세요.'; end if;
 if p_action in ('pending','appeal') then
  if c.status='approved' then raise exception '이미 보전 승인된 주문입니다. 정산 또는 취소 처리를 이용하세요.'; end if;
  v_status:=p_action; v_reason:=coalesce(nullif(trim(p_reason),''),c.reason);
  if v_reason is null or length(v_reason)>500 then raise exception '취소 사유를 입력하세요.'; end if;
  if c.status is null then
   if a.action in ('edit','partial','exclude') then raise exception '부분 취소 또는 별도 수정 주문은 먼저 금액을 확인하세요.'; end if;
   insert into public.printer_adjustments_v16(owner_id,channel,order_id,ordered_at,action,reason)
    values(u,p_channel,p_order_id,p_ordered_at,'restore','[보전 예정] '||left(v_reason,480)) returning id into k;
   insert into public.order_compensations_v1458(owner_id,channel,order_id,ordered_at,gross,status,reason,adjustment_id)
    values(u,p_channel,p_order_id,p_ordered_at,r.gross,v_status,v_reason,k);
  else
   update public.order_compensations_v1458 set status=v_status,reason=v_reason,updated_at=now()
    where owner_id=u and channel=p_channel and order_id=p_order_id and ordered_at=p_ordered_at;
  end if;
 elsif p_action='approve' then
  if c.status is null or c.status not in ('pending','appeal') then raise exception '검토중인 주문만 보전 승인할 수 있습니다.'; end if;
  -- Approval records a status only. No new sales adjustment or settlement row.
  update public.order_compensations_v1458 set status='approved',updated_at=now()
   where owner_id=u and channel=p_channel and order_id=p_order_id and ordered_at=p_ordered_at;
 elsif p_action='settle' then
  if c.status is distinct from 'approved' then raise exception '먼저 보전 승인(정산전) 처리하세요.'; end if;
  if p_amount is null or p_amount<=0 or p_amount>2147483647 or p_deposit_date is null or p_deposit_date<d or p_deposit_date>(now() at time zone 'Asia/Seoul')::date then raise exception '실제 보전금액과 입금일을 확인하세요.'; end if;
  select settlement_rate into rate from public.finance_channel_rates
   where user_id=u and channel=p_channel and ((scope='day' and effective_date=d) or (scope='month' and date_trunc('month',effective_date)=date_trunc('month',d)))
   order by case when scope='day' then 0 else 1 end,effective_date desc limit 1;
  if rate is null then raise exception '주문일의 채널별 정산 설정이 없습니다. 기존 정산 설정을 확인하세요.'; end if;
  insert into public.settlement_extras(user_id,deposit_date,channel,kind,amount,profit_amount,memo)
   values(u,p_deposit_date,p_channel,'cancel_compensation',p_amount,p_amount-c.gross*rate/100,left('취소 주문 보전 · '||p_order_id||' · '||d::text,300)) returning id into e;
  update public.order_compensations_v1458 set status='settled',actual_amount=p_amount,deposit_date=p_deposit_date,extra_id=e,updated_at=now()
   where owner_id=u and channel=p_channel and order_id=p_order_id and ordered_at=p_ordered_at;
 elsif p_action='reject' then
  if c.status is null or c.status not in ('pending','appeal','approved') then raise exception '검토중 또는 정산전 주문만 취소할 수 있습니다.'; end if;
  insert into public.printer_adjustments_v16(owner_id,channel,order_id,ordered_at,action,reason)
   values(u,p_channel,p_order_id,p_ordered_at,'cancel','[보전불가] '||left(c.reason,480)) returning id into k;
  update public.order_compensations_v1458 set status='rejected',adjustment_id=k,updated_at=now()
   where owner_id=u and channel=p_channel and order_id=p_order_id and ordered_at=p_ordered_at;
 end if;
 select status into v_status from public.order_compensations_v1458 where owner_id=u and channel=p_channel and order_id=p_order_id and ordered_at=p_ordered_at;
 return jsonb_build_object('status',v_status);
end $$;
revoke all on function public.ks_compensation_v1458(text,text,timestamptz,text,text,bigint,date) from public, anon;
grant execute on function public.ks_compensation_v1458(text,text,timestamptz,text,text,bigint,date) to authenticated;
commit;
notify pgrst, 'reload schema';
