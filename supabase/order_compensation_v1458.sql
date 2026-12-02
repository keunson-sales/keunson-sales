-- V14.58: shipped-cancelled order compensation; existing data is not rewritten.
begin;
alter table public.settlement_extras add column if not exists profit_amount numeric;
alter table public.settlement_extras drop constraint if exists settlement_extras_kind_check;
alter table public.settlement_extras add constraint settlement_extras_kind_check check(kind in ('single_meal','card_refund','other','cancel_compensation'));
create table if not exists public.order_compensations_v1458 (
 owner_id uuid not null, channel text not null check(channel in ('baemin','coupang')),
 order_id text not null, ordered_at timestamptz not null, gross integer not null check(gross>0),
 status text not null check(status in ('pending','appeal','settled','rejected')),
 reason text not null check(length(trim(reason)) between 1 and 500),
 actual_amount bigint, deposit_date date, extra_id uuid unique references public.settlement_extras(id),
 adjustment_id bigint not null references public.printer_adjustments_v16(id),
 created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
 primary key(owner_id,channel,order_id,ordered_at),
 foreign key(owner_id,channel,order_id,ordered_at) references public.printer_orders_v14(owner_id,channel,order_id,ordered_at),
 check((status='settled' and actual_amount>0 and deposit_date is not null and extra_id is not null) or (status<>'settled' and actual_amount is null and deposit_date is null and extra_id is null))
);
alter table public.order_compensations_v1458 enable row level security;
revoke all on public.order_compensations_v1458 from public, anon, authenticated;
grant select on public.order_compensations_v1458 to authenticated;
drop policy if exists compensation_read on public.order_compensations_v1458;
create policy compensation_read on public.order_compensations_v1458 for select to authenticated using(owner_id=(select public.store_owner_id()));
create index if not exists order_compensations_pending_v1458 on public.order_compensations_v1458(owner_id,status,ordered_at desc);

-- All case changes and associated order/settlement changes commit atomically.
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
 if p_channel not in ('baemin','coupang') or p_action not in ('pending','appeal','settle','reject') then raise exception '처리 유형 확인 필요'; end if;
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
 elsif p_action='settle' then
  if c.status not in ('pending','appeal') or c.status is null then raise exception '먼저 추가정산 예정에 등록하세요.'; end if;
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
  if c.status not in ('pending','appeal') or c.status is null then raise exception '먼저 추가정산 예정에 등록하세요.'; end if;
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
