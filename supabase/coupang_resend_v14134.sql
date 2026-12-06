-- V14.134: zero-price Coupang resend cases, separate from revenue and customer order counts.
create table if not exists public.coupang_resends_v14134 (
 owner_id uuid not null references auth.users(id), review_key text not null,
 occurred_at timestamptz not null, original_order_id text, original_ordered_at timestamptz,
 status text not null default 'approved' check(status in ('approved','settled','rejected')),
 actual_amount bigint, deposit_date date, extra_id uuid references public.settlement_extras(id),
 created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
 primary key(owner_id,review_key),
 foreign key(owner_id,review_key) references public.order_review_v113(owner_id,review_key),
 check((original_order_id is null)=(original_ordered_at is null)),
 check((status='settled' and actual_amount>0 and deposit_date is not null and extra_id is not null) or (status<>'settled' and actual_amount is null and deposit_date is null and extra_id is null))
);
alter table public.coupang_resends_v14134 enable row level security;
revoke all on public.coupang_resends_v14134 from public,anon,authenticated;
grant select on public.coupang_resends_v14134 to authenticated;
drop policy if exists resend_read_v14134 on public.coupang_resends_v14134;
create policy resend_read_v14134 on public.coupang_resends_v14134 for select to authenticated using(owner_id=auth.uid() or owner_id=public.store_owner_id());
create index if not exists resend_date_v14134 on public.coupang_resends_v14134(owner_id,occurred_at desc);
-- Keep collector-owned review revisions intact. Filter registered cases out of the open review queue.
create or replace view public.order_review_open_v14134 with (security_invoker=true) as
 select r.* from public.order_review_v113 r where r.status='open'
 and not exists(select 1 from public.coupang_resends_v14134 c where c.owner_id=r.owner_id and c.review_key=r.review_key);
revoke all on public.order_review_open_v14134 from public,anon,authenticated;
grant select on public.order_review_open_v14134 to authenticated;
-- Reuse the existing count RPCs; no new automatic requests.
do $m$
declare f regprocedure; olddef text; newdef text;
begin
 foreach f in array array['public.ks_live_orders_review_v113(date)'::regprocedure,'public.ks_walkin_review_totals_v113(date,date,uuid,integer)'::regprocedure] loop
  olddef:=pg_get_functiondef(f);
  newdef:=replace(olddef,'from public.order_review_v113 where','from public.order_review_open_v14134 where');
  if newdef=olddef and position('from public.order_review_open_v14134 where' in olddef)=0 then raise exception 'review count source not matched';end if;
  if newdef<>olddef then execute newdef;end if;
 end loop;
end $m$;
create or replace function public.ks_coupang_resend_v14134(p_review_key text,p_action text,p_order_id text default null,p_amount bigint default null,p_deposit_date date default null)
returns jsonb language plpgsql security definer set search_path=pg_catalog,public as $f$
declare u uuid:=auth.uid(); r public.order_review_v113%rowtype; c public.coupang_resends_v14134%rowtype; o public.printer_orders_v14%rowtype; layout jsonb; n integer; extra uuid; today date:=(now() at time zone 'Asia/Seoul')::date;
begin
 if u is null or u is distinct from public.store_owner_id() or lower(coalesce(auth.jwt()->>'email',''))<>'fcorea@naver.com' then raise exception '관리자만 처리할 수 있습니다.';end if;
 if p_review_key is null or p_review_key !~ '^[0-9a-f]{64}$' or p_action is null or p_action not in ('create','link','settle','reject') then raise exception '처리 항목 확인 필요';end if;
 if p_action='create' then
  select * into r from public.order_review_v113 where owner_id=u and review_key=p_review_key for update;
  if not found then raise exception '검토 기록 없음';end if;
  select * into c from public.coupang_resends_v14134 where owner_id=u and review_key=p_review_key;
  if found then return to_jsonb(c);end if;
  if r.channel<>'coupang' or r.kind<>'money' or r.impact<>'held' or r.status<>'open' then raise exception '쿠팡 매출 보류 영수증만 등록 가능';end if;
  select d.layout into layout from public.order_review_receipt_v14127 d where d.owner_id=u and d.review_key=p_review_key and d.channel='coupang';
  if layout is null or not exists(select 1 from jsonb_array_elements(layout) x where x->>1 in ('주문금액','총 주문금액','총주문금액') and x->3='0'::jsonb)
  or not exists(select 1 from jsonb_array_elements(layout) x where x->>1 in ('총 결제금액','총결제금액') and x->3='0'::jsonb)
  or exists(select 1 from jsonb_array_elements(layout) x where x->>1 in ('주문금액','총 주문금액','총주문금액','총 결제금액','총결제금액','카드결제','현금결제','배달비') and x->3 is not null and x->3<>'null'::jsonb and x->3<>'0'::jsonb)
  then raise exception '0원 영수증 증빙 확인 필요';end if;
  insert into public.coupang_resends_v14134(owner_id,review_key,occurred_at) values(u,p_review_key,coalesce(r.ordered_at,r.first_seen)) returning * into c;
 else
  select * into c from public.coupang_resends_v14134 where owner_id=u and review_key=p_review_key for update;
  if not found then raise exception '재발송 기록 없음';end if;
  if p_action='link' then
   if c.status<>'approved' then raise exception '정산예정 건만 원주문 연결 가능';end if;
   if length(coalesce(btrim(p_order_id),'')) not between 1 and 80 then raise exception '원주문번호 확인 필요';end if;
   select count(*) into n from public.printer_orders_v14 where owner_id=u and channel='coupang' and order_id=btrim(p_order_id) and gross>0 and ordered_at<=c.occurred_at and ordered_at>=c.occurred_at-interval '48 hours';
   if n<>1 then raise exception '48시간 이내 일치 원주문 1건 필요';end if;
   select * into o from public.printer_orders_v14 where owner_id=u and channel='coupang' and order_id=btrim(p_order_id) and gross>0 and ordered_at<=c.occurred_at and ordered_at>=c.occurred_at-interval '48 hours';
   if exists(select 1 from public.coupang_resends_v14134 x where x.owner_id=u and x.review_key<>p_review_key and x.original_order_id=o.order_id and x.original_ordered_at=o.ordered_at and x.status<>'rejected') or exists(select 1 from public.order_recooks_v14102 x where x.owner_id=u and x.channel='coupang' and x.original_order_id=o.order_id and x.original_ordered_at=o.ordered_at and x.status in ('approved','settled')) then raise exception '이미 재발송 또는 재조리 관리 중인 원주문';end if;
   update public.coupang_resends_v14134 set original_order_id=o.order_id,original_ordered_at=o.ordered_at,updated_at=now() where owner_id=u and review_key=p_review_key returning * into c;
  else
   if c.status<>'approved' then raise exception '정산예정 건만 처리 가능';end if;
   if p_action='settle' then
    if p_amount is null or p_amount<=0 or p_amount>2147483647 or p_deposit_date is null or p_deposit_date<(c.occurred_at at time zone 'Asia/Seoul')::date or p_deposit_date>today then raise exception '실제 보상금 및 입금일 확인 필요';end if;
    insert into public.settlement_extras(user_id,deposit_date,channel,kind,amount,profit_amount,memo) values(u,p_deposit_date,'coupang','cancel_compensation',p_amount,p_amount,left('오배달 재발송 손실보상 · '||coalesce(c.original_order_id,left(c.review_key,12)),300)) returning id into extra;
    update public.coupang_resends_v14134 set status='settled',actual_amount=p_amount,deposit_date=p_deposit_date,extra_id=extra,updated_at=now() where owner_id=u and review_key=p_review_key returning * into c;
   else
    update public.coupang_resends_v14134 set status='rejected',updated_at=now() where owner_id=u and review_key=p_review_key returning * into c;
   end if;
  end if;
 end if;
 return to_jsonb(c);
end $f$;
revoke all on function public.ks_coupang_resend_v14134(text,text,text,bigint,date) from public,anon,authenticated;
grant execute on function public.ks_coupang_resend_v14134(text,text,text,bigint,date) to authenticated;
notify pgrst,'reload schema';
