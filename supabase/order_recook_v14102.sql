-- V14.102: independent re-cooking cases. Existing compensation orders and sales untouched.
begin;
create table if not exists public.order_recooks_v14102 (
 owner_id uuid not null references auth.users(id), id uuid not null,
 channel text not null check(channel in ('baemin','coupang','yogiyo')),
 original_order_id text not null, original_ordered_at timestamptz not null,
 order_id text not null, ordered_at timestamptz not null default now(),
 gross bigint not null check(gross>0), items jsonb,
 burden text not null check(burden in ('store','platform')),
 status text not null check(status in ('approved','settled','rejected','store')),
 reason text not null check(length(reason) between 1 and 500),
 actual_amount bigint, deposit_date date, extra_id uuid references public.settlement_extras(id),
 created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
 primary key(owner_id,id), unique(owner_id,channel,original_order_id,original_ordered_at,order_id),
 check((burden='store' and status='store') or (burden='platform' and status in ('approved','settled','rejected'))),
 check((status='settled' and actual_amount>0 and deposit_date is not null and extra_id is not null) or (status<>'settled' and actual_amount is null and deposit_date is null and extra_id is null))
);
create index if not exists order_recooks_v14102_date on public.order_recooks_v14102(owner_id,ordered_at,id);
alter table public.order_recooks_v14102 enable row level security;
revoke all on public.order_recooks_v14102 from public,anon,authenticated;
grant select on public.order_recooks_v14102 to authenticated;
drop policy if exists recook_read_v14102 on public.order_recooks_v14102;
create policy recook_read_v14102 on public.order_recooks_v14102 for select to authenticated using(owner_id=auth.uid() or owner_id=public.store_owner_id());
create or replace function public.ks_recook_v14102(p_id uuid,p_action text,p_channel text default null,p_order_id text default null,p_ordered_at timestamptz default null,p_burden text default null,p_reason text default null,p_amount bigint default null,p_deposit_date date default null)
returns jsonb language plpgsql security definer set search_path=pg_catalog,public as $$
declare u uuid:=auth.uid(); r public.printer_orders_v14%rowtype; c public.order_recooks_v14102%rowtype; a public.printer_adjustments_v16%rowtype; n integer; extra uuid; d date;
begin
 if u is null or u is distinct from public.store_owner_id() or lower(coalesce(auth.jwt()->>'email',''))<>'fcorea@naver.com' then raise exception '관리자만 재조리를 처리할 수 있습니다.'; end if;
 if p_id is null or p_action is null or p_action not in ('create','settle','reject') then raise exception '처리 유형 확인 필요'; end if;
 if p_action='create' then
  if p_channel is null or p_channel not in ('baemin','coupang','yogiyo') or p_order_id is null or p_ordered_at is null or p_burden is null or p_burden not in ('store','platform') or length(coalesce(btrim(p_reason),'')) not between 1 and 500 then raise exception '원주문, 부담 주체, 사유 확인 필요'; end if;
  select * into r from public.printer_orders_v14 where owner_id=u and channel=p_channel and order_id=p_order_id and ordered_at=p_ordered_at for update;
  if not found or r.gross is null or r.gross<=0 then raise exception '원본 수집 주문 없음 또는 금액 확인 필요'; end if;
  if (r.ordered_at at time zone 'Asia/Seoul')::date<date '2026-12-01' or r.ordered_at>now() then raise exception '원주문 날짜 확인 필요'; end if;
  select * into c from public.order_recooks_v14102 where owner_id=u and id=p_id;
  if found then
   if c.channel=p_channel and c.original_order_id=p_order_id and c.original_ordered_at=p_ordered_at and c.burden=p_burden and c.reason=btrim(p_reason) then return to_jsonb(c); end if;
   raise exception '이미 사용된 등록 식별자입니다. 목록을 확인하세요.';
  end if;
  select * into a from public.printer_adjustments_v16 where owner_id=u and channel=p_channel and order_id=p_order_id and ordered_at=p_ordered_at order by id desc limit 1;
  if a.action is not null and a.action<>'restore' then raise exception '취소·수정된 원주문입니다. 먼저 원주문 상태를 확인하세요.'; end if;
  if exists(select 1 from public.order_compensations_v1458 where owner_id=u and channel=p_channel and order_id=p_order_id and ordered_at=p_ordered_at) then raise exception '이미 취소 보전 관리 중인 원주문입니다.'; end if;
  select count(*)+1 into n from public.order_recooks_v14102 where owner_id=u and channel=p_channel and original_order_id=p_order_id and original_ordered_at=p_ordered_at;
  insert into public.order_recooks_v14102(owner_id,id,channel,original_order_id,original_ordered_at,order_id,gross,items,burden,status,reason)
  values(u,p_id,p_channel,p_order_id,p_ordered_at,p_order_id||'-재조리'||case when n=1 then '' else n::text end,r.gross,r.items,p_burden,case when p_burden='store' then 'store' else 'approved' end,btrim(p_reason)) returning * into c;
 else
  select * into c from public.order_recooks_v14102 where owner_id=u and id=p_id for update;
  if not found then raise exception '재조리 내역 없음'; end if;
  if c.status<>'approved' then raise exception '정산예정 건만 처리할 수 있습니다.'; end if;
  if p_action='settle' then
   d:=(c.ordered_at at time zone 'Asia/Seoul')::date;
   if p_amount is null or p_amount<=0 or p_amount>2147483647 or p_deposit_date is null or p_deposit_date<d or p_deposit_date>(now() at time zone 'Asia/Seoul')::date then raise exception '실제 보상금 및 입금일 확인 필요'; end if;
   -- Gross remains original selling price. Actual compensation is the only additional settlement; no platform rate on recook gross.
   insert into public.settlement_extras(user_id,deposit_date,channel,kind,amount,profit_amount,memo)
   values(u,p_deposit_date,c.channel,'cancel_compensation',p_amount,p_amount,left('재조리 보상 · '||c.order_id||' · '||d::text,300)) returning id into extra;
   update public.order_recooks_v14102 set status='settled',actual_amount=p_amount,deposit_date=p_deposit_date,extra_id=extra,updated_at=now() where owner_id=u and id=p_id returning * into c;
  else
   update public.order_recooks_v14102 set status='rejected',updated_at=now() where owner_id=u and id=p_id returning * into c;
  end if;
 end if;
 return to_jsonb(c);
end $$;
revoke all on function public.ks_recook_v14102(uuid,text,text,text,timestamptz,text,text,bigint,date) from public,anon,authenticated;
grant execute on function public.ks_recook_v14102(uuid,text,text,text,timestamptz,text,text,bigint,date) to authenticated;
commit;
notify pgrst,'reload schema';
