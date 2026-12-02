-- V14.67: realtime order totals with separately saved advertising fields.
begin;
create or replace function public.ks_save_live_ads_v1467(p_row jsonb,p_convert boolean default false)
returns void language plpgsql security invoker set search_path=pg_catalog,public as $$
declare u uuid:=auth.uid(); r public.daily_sales%rowtype; affected integer;
begin
 if u is null or u is distinct from public.store_owner_id() or lower(coalesce(auth.jwt()->>'email',''))<>'fcorea@naver.com' then raise exception '관리자만 광고 실적을 저장할 수 있습니다.'; end if;
 r:=jsonb_populate_record(null::public.daily_sales,p_row);
 if r.user_id is distinct from u or r.sale_date is null or r.sale_date<date '2026-12-01' or r.sale_date>(now() at time zone 'Asia/Seoul')::date or r.channel is null or r.channel not in ('baemin','coupang','yogiyo') then raise exception '실시간 매출 채널 및 날짜를 확인하세요.'; end if;
 if r.sales is null or r.orders is null or least(r.sales,r.orders,r.ad_sales,r.ad_spend,r.ad_impressions,r.ad_clicks,r.ad_orders,r.new_customers)<0 then raise exception '광고 실적 및 매출 값 확인 필요'; end if;
 if p_convert is true and not exists(select 1 from public.printer_orders_v14 x where x.owner_id=u and x.channel=r.channel and x.ordered_at>=(r.sale_date::timestamp at time zone 'Asia/Seoul') and x.ordered_at<((r.sale_date+1)::timestamp at time zone 'Asia/Seoul')) then raise exception '수집 주문 없음: 기존 확정 매출 유지'; end if;
 r.notes:='[실시간매출연동] '||trim(replace(coalesce(r.notes,''),'[실시간매출연동]',''));
 insert into public.daily_sales(user_id,sale_date,channel,sales,orders,ad_sales,ad_spend,ad_impressions,ad_clicks,ad_orders,new_customers,ad_order_amount,notes,updated_at)
 values(u,r.sale_date,r.channel,r.sales,r.orders,r.ad_sales,r.ad_spend,r.ad_impressions,r.ad_clicks,r.ad_orders,r.new_customers,r.ad_order_amount,r.notes,now())
 on conflict(user_id,sale_date,channel) do update set
 ad_sales=excluded.ad_sales,ad_spend=excluded.ad_spend,ad_impressions=excluded.ad_impressions,ad_clicks=excluded.ad_clicks,ad_orders=excluded.ad_orders,new_customers=excluded.new_customers,notes=excluded.notes,updated_at=now()
 where left(coalesce(daily_sales.notes,''),length('[실시간매출연동]'))='[실시간매출연동]' or p_convert is true;
 get diagnostics affected=row_count;
 if affected<>1 then raise exception '확정 매출이 존재합니다. 실시간 전환을 확인하고 다시 저장하세요.'; end if;
end $$;
revoke all on function public.ks_save_live_ads_v1467(jsonb,boolean) from public,anon;
grant execute on function public.ks_save_live_ads_v1467(jsonb,boolean) to authenticated;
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
 if exists(select 1 from public.daily_sales where user_id=u and sale_date=d and channel=p_channel and left(coalesce(notes,''),length('[실시간매출연동]'))<>'[실시간매출연동]') then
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
