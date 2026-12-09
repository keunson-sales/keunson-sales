begin;
create table public.coupang_settlement_v14218(
owner_id uuid not null references auth.users(id) on delete cascade,
merchant_id text not null check(merchant_id ~ '^[0-9]{1,20}$'),
order_date date not null,order_id text not null check(order_id ~ '^[A-Z0-9]{6}$'),
ordered_at timestamptz not null,captured_at timestamptz not null,
status text not null check(status in ('정산완료','정산예정','주문취소','재주문')),
order_type text not null,header_gross integer check(header_gross>=0),deposit_date date,
gross integer check(gross>=0),coupon integer check(coupon>=0),instant_discount integer check(instant_discount>=0),
commission integer check(commission>=0),pg_fee integer check(pg_fee>=0),delivery_fee integer check(delivery_fee>=0),
ad_fee integer check(ad_fee>=0),vat integer check(vat>=0),net integer,cancel_amount integer check(cancel_amount>=0),payout integer check(payout>=0),details jsonb not null default '{}'::jsonb,
primary key(owner_id,order_date,order_id),
check(order_date=(ordered_at at time zone 'Asia/Seoul')::date),
check(octet_length(details::text)<=40000),
check(case when status in ('정산완료','정산예정') then gross is not null and gross>0 and coupon is not null and instant_discount is not null and commission is not null and pg_fee is not null and delivery_fee is not null and ad_fee is not null and vat is not null and net is not null and gross-coupon-instant_discount-commission-pg_fee-delivery_fee-ad_fee-vat=net and (header_gross is null or gross=header_gross) and cancel_amount is null and payout is null when status='주문취소' then cancel_amount is not null and net is null else gross is not null and gross=0 and payout is not null and net is null end)
);
alter table public.coupang_settlement_v14218 enable row level security;
revoke all on public.coupang_settlement_v14218 from public,anon,authenticated;
grant select,insert,update on public.coupang_settlement_v14218 to authenticated;
create policy c218read on public.coupang_settlement_v14218 for select to authenticated using ((select auth.uid())=owner_id);
create policy c218insert on public.coupang_settlement_v14218 for insert to authenticated with check ((select auth.uid())=owner_id);
create policy c218update on public.coupang_settlement_v14218 for update to authenticated using ((select auth.uid())=owner_id) with check ((select auth.uid())=owner_id);
create function public.ks_import_coupang_settlement218(p_rows jsonb) returns integer language plpgsql security invoker set search_path='' as $$
declare changed integer;
begin
if auth.uid() is null or jsonb_typeof(p_rows)<>'array' or jsonb_array_length(p_rows)>200 then raise exception 'invalid batch'; end if;
insert into public.coupang_settlement_v14218 as old(owner_id,merchant_id,order_date,order_id,ordered_at,captured_at,status,order_type,header_gross,deposit_date,gross,coupon,instant_discount,commission,pg_fee,delivery_fee,ad_fee,vat,net,cancel_amount,payout,details)
select auth.uid(),r.merchant_id,r.order_date,r.order_id,r.ordered_at,r.captured_at,r.status,r.order_type,r.header_gross,r.deposit_date,r.gross,r.coupon,r.instant_discount,r.commission,r.pg_fee,r.delivery_fee,r.ad_fee,r.vat,r.net,r.cancel_amount,r.payout,r.details from jsonb_populate_recordset(null::public.coupang_settlement_v14218,p_rows) r
on conflict(owner_id,order_date,order_id) do update set ordered_at=excluded.ordered_at,captured_at=excluded.captured_at,status=excluded.status,order_type=excluded.order_type,header_gross=excluded.header_gross,deposit_date=coalesce(excluded.deposit_date,old.deposit_date),gross=excluded.gross,coupon=excluded.coupon,instant_discount=excluded.instant_discount,commission=excluded.commission,pg_fee=excluded.pg_fee,delivery_fee=excluded.delivery_fee,ad_fee=excluded.ad_fee,vat=excluded.vat,net=excluded.net,cancel_amount=excluded.cancel_amount,payout=excluded.payout,details=old.details||excluded.details
where old.merchant_id=excluded.merchant_id and ((old.status=excluded.status and excluded.captured_at>old.captured_at) or (old.status='정산예정' and excluded.status='정산완료'));
get diagnostics changed=row_count;return changed;
end $$;
revoke all on function public.ks_import_coupang_settlement218(jsonb) from public,anon;
grant execute on function public.ks_import_coupang_settlement218(jsonb) to authenticated;
commit;
