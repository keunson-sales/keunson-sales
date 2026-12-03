-- Optional privacy-preserving evidence for held Baemin receipts. No raw text or addresses.
begin;
create table if not exists public.order_review_evidence_v14104 (
 owner_id uuid not null default auth.uid(),
 review_key text not null check(review_key ~ '^[0-9a-f]{64}$'),
 order_id text not null check(order_id ~ '^[A-Z0-9]{8,25}$'),
 ordered_at timestamptz not null,
 gross bigint not null check(gross between 0 and 2147483647),
 discount bigint not null check(discount between 0 and 2147483647),
 total bigint not null check(total between 0 and 2147483647),
 delivery_fee bigint check(delivery_fee between 0 and 2147483647),
 store_delivery boolean not null,
 created_at timestamptz not null default now(),
 primary key(owner_id,review_key)
);
alter table public.order_review_evidence_v14104 enable row level security;
revoke all on public.order_review_evidence_v14104 from public,anon,authenticated;
grant select on public.order_review_evidence_v14104 to authenticated;
drop policy if exists review_evidence_read_v14104 on public.order_review_evidence_v14104;
create policy review_evidence_read_v14104 on public.order_review_evidence_v14104 for select to authenticated using(owner_id=auth.uid());
create or replace function public.ks_sync_review_evidence_v14104(batch jsonb)
returns table(review_key text) language plpgsql security definer set search_path=pg_catalog,public as $$
declare u uuid:=auth.uid(); entry jsonb; x record;
begin
 if u is null or u is distinct from public.store_owner_id() then raise exception '관리자만 가능'; end if;
 if jsonb_typeof(batch) is distinct from 'array' or jsonb_array_length(batch)>20 then raise exception 'invalid batch'; end if;
 for entry in select value from jsonb_array_elements(batch) loop
  begin
   select * into x from jsonb_to_record(entry) as t(review_key text,order_id text,ordered_at timestamptz,gross bigint,discount bigint,total bigint,delivery_fee bigint,store_delivery boolean);
   if x.ordered_at is null or (x.ordered_at at time zone 'Asia/Seoul')::date<date '2026-12-01' or x.ordered_at>now()+interval '1 minute' then continue; end if;
   insert into public.order_review_evidence_v14104(owner_id,review_key,order_id,ordered_at,gross,discount,total,delivery_fee,store_delivery)
   values(u,x.review_key,x.order_id,x.ordered_at,x.gross,x.discount,x.total,x.delivery_fee,x.store_delivery)
   on conflict on constraint order_review_evidence_v14104_pkey do nothing;
   if exists(select 1 from public.order_review_evidence_v14104 e where e.owner_id=u and e.review_key=x.review_key and row(e.order_id,e.ordered_at,e.gross,e.discount,e.total,e.delivery_fee,e.store_delivery) is not distinct from row(x.order_id,x.ordered_at,x.gross,x.discount,x.total,x.delivery_fee,x.store_delivery)) then return query select x.review_key; end if;
  exception when check_violation or not_null_violation or data_exception then continue;
  end;
 end loop;
end $$;
revoke all on function public.ks_sync_review_evidence_v14104(jsonb) from public,anon,authenticated;
grant execute on function public.ks_sync_review_evidence_v14104(jsonb) to authenticated;
commit;
notify pgrst,'reload schema';
