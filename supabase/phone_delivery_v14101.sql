-- V14.101: independent manually registered phone-delivery orders.
-- No changes to existing POS/kiosk collection tables, historic sales or credentials.
begin;
create table if not exists public.phone_delivery_orders_v14101 (
  owner_id uuid not null references auth.users(id),
  id uuid not null,
  ordered_at timestamptz not null,
  payment text not null check(payment in ('card','cash')),
  items jsonb not null check(jsonb_typeof(items)='array' and jsonb_array_length(items) between 1 and 100),
  sale bigint not null check(sale between 1 and 100000000),
  delivery_fee bigint not null check(delivery_fee between 0 and 1000000),
  state text not null default 'active' check(state in ('active','cancelled')),
  revision integer not null default 1 check(revision>0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  cancelled_at timestamptz,
  primary key(owner_id,id),
  check((state='cancelled')=(cancelled_at is not null))
);
create index if not exists phone_delivery_orders_v14101_date on public.phone_delivery_orders_v14101(owner_id,ordered_at,id);
alter table public.phone_delivery_orders_v14101 enable row level security;
revoke all on public.phone_delivery_orders_v14101 from public,anon,authenticated;
grant select on public.phone_delivery_orders_v14101 to authenticated;
drop policy if exists phone_delivery_read_v14101 on public.phone_delivery_orders_v14101;
create policy phone_delivery_read_v14101 on public.phone_delivery_orders_v14101 for select to authenticated using(owner_id=auth.uid() or owner_id=public.store_owner_id());
create or replace function public.ks_save_phone_delivery_v14101(
  p_id uuid,p_expected_revision integer,p_ordered_at timestamptz,p_payment text,p_items jsonb,p_delivery_fee bigint,p_cancel boolean default false
) returns jsonb language plpgsql security definer set search_path=pg_catalog,public as $$
declare
  u uuid:=auth.uid(); r public.phone_delivery_orders_v14101%rowtype;
  item jsonb; normalized jsonb:='[]'::jsonb; nm text; price numeric; qty numeric; line_total bigint; subtotal bigint:=0;
begin
  if u is null or u is distinct from public.store_owner_id() or lower(coalesce(auth.jwt()->>'email',''))<>'fcorea@naver.com' then
    raise exception '관리자만 전화배달 주문을 등록·변경할 수 있습니다.';
  end if;
  if p_id is null or p_expected_revision is null or p_expected_revision<0 or p_cancel is null then raise exception '주문 식별 정보 확인 필요'; end if;
  if p_cancel then
    if p_expected_revision<1 then raise exception '저장된 주문만 취소할 수 있습니다.'; end if;
    update public.phone_delivery_orders_v14101
       set state='cancelled',cancelled_at=now(),updated_at=now(),revision=revision+1
     where owner_id=u and id=p_id and revision=p_expected_revision and state='active'
     returning * into r;
    if not found then raise exception '이미 변경 또는 취소된 주문입니다. 새로 조회하세요.'; end if;
    return to_jsonb(r);
  end if;
  if p_ordered_at is null or p_ordered_at<timestamptz '2026-12-01 00:00:00+09' or p_ordered_at>now()+interval '1 minute' then raise exception '주문 날짜·시간을 확인하세요 (12월 1일 이후, 미래 제외).'; end if;
  if p_payment is null or p_payment not in ('card','cash') or p_delivery_fee is null or p_delivery_fee<0 or p_delivery_fee>1000000 then raise exception '결제 방식과 배달비를 확인하세요.'; end if;
  if p_items is null or jsonb_typeof(p_items)<>'array' then raise exception '상품 내역 확인 필요'; end if;
  if jsonb_array_length(p_items) not between 1 and 100 or octet_length(p_items::text)>100000 then raise exception '상품은 1~100개 항목까지 등록할 수 있습니다.'; end if;
  for item in select value from jsonb_array_elements(p_items) loop
    if jsonb_typeof(item) is distinct from 'object' or jsonb_typeof(item->'name') is distinct from 'string' or jsonb_typeof(item->'price') is distinct from 'number' or jsonb_typeof(item->'quantity') is distinct from 'number' then raise exception '상품명, 판매가, 수량 확인 필요'; end if;
    nm:=btrim(item->>'name'); price:=(item->>'price')::numeric; qty:=(item->>'quantity')::numeric;
    if length(nm) not between 1 and 200 or price<>trunc(price) or price not between 0 and 10000000 or qty<>trunc(qty) or qty not between 1 and 1000 then raise exception '상품명, 원 단위 판매가 또는 정수 수량 확인 필요'; end if;
    if price*qty>100000000 then raise exception '상품 금액 한도 초과'; end if;
    line_total:=(price*qty)::bigint; subtotal:=subtotal+line_total;
    if subtotal>100000000 then raise exception '상품매출 한도 초과'; end if;
    normalized:=normalized||jsonb_build_array(jsonb_build_object('name',nm,'price',price::bigint,'quantity',qty::integer,'amount',line_total,'options','[]'::jsonb));
  end loop;
  if subtotal<=0 then raise exception '상품매출은 0원보다 커야 합니다.'; end if;
  if p_expected_revision=0 then
    insert into public.phone_delivery_orders_v14101(owner_id,id,ordered_at,payment,items,sale,delivery_fee)
    values(u,p_id,p_ordered_at,p_payment,normalized,subtotal,p_delivery_fee)
    on conflict(owner_id,id) do nothing returning * into r;
    if not found then
      select * into r from public.phone_delivery_orders_v14101 where owner_id=u and id=p_id;
      if not found or r.revision<>1 or r.state<>'active' or r.ordered_at is distinct from p_ordered_at or r.payment is distinct from p_payment or r.items is distinct from normalized or r.delivery_fee is distinct from p_delivery_fee then
        raise exception '같은 주문번호가 이미 등록되었습니다. 조회 후 수정하세요.';
      end if;
    end if;
  else
    update public.phone_delivery_orders_v14101
       set ordered_at=p_ordered_at,payment=p_payment,items=normalized,sale=subtotal,delivery_fee=p_delivery_fee,revision=revision+1,updated_at=now()
     where owner_id=u and id=p_id and revision=p_expected_revision and state='active'
     returning * into r;
    if not found then raise exception '다른 화면에서 변경 또는 취소된 주문입니다. 다시 조회하세요.'; end if;
  end if;
  return to_jsonb(r);
end $$;
revoke all on function public.ks_save_phone_delivery_v14101(uuid,integer,timestamptz,text,jsonb,bigint,boolean) from public,anon,authenticated;
grant execute on function public.ks_save_phone_delivery_v14101(uuid,integer,timestamptz,text,jsonb,bigint,boolean) to authenticated;
commit;
notify pgrst,'reload schema';
