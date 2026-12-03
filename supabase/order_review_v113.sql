begin;
create table if not exists public.order_review_v113 (
 owner_id uuid not null default auth.uid(), review_key text not null check(review_key ~ '^[0-9a-f]{64}$'),
 revision integer not null check(revision>0), channel text not null check(channel in ('baemin','coupang','yogiyo','ddangyo','special','naver','pos','kiosk')),
 kind text not null check(kind in ('money','menu','duplicate','cancel','transfer','capture')),
 reason text not null check(reason in ('parse_failed','encoding','amount_mismatch','unknown_amount','unknown_discount','unknown_cancel','duplicate_conflict','menu_failed','transfer_failed','capture_failed','unresolved_refund')),
 impact text not null check(impact in ('included','held','unknown','excluded')),
 amount bigint check(amount>=0), order_id text check(order_id ~ '^[A-Za-z0-9:-]{1,80}$'), ordered_at timestamptz,
 status text not null check(status in ('open','resolved')), first_seen timestamptz not null, last_changed timestamptz not null,
 primary key(owner_id,review_key));
create table if not exists public.order_review_history_v113 (like public.order_review_v113 including defaults including constraints);
create unique index if not exists order_review_history_key_v113 on public.order_review_history_v113(owner_id,review_key,revision);
create index if not exists order_review_open_v113 on public.order_review_v113(owner_id,last_changed desc) where status='open';
alter table public.order_review_v113 enable row level security;
alter table public.order_review_history_v113 enable row level security;
revoke all on public.order_review_v113,public.order_review_history_v113 from public,anon,authenticated;
grant select on public.order_review_v113,public.order_review_history_v113 to authenticated;
drop policy if exists review_own_v113 on public.order_review_v113;
create policy review_own_v113 on public.order_review_v113 for select to authenticated using(owner_id=auth.uid());
drop policy if exists review_history_own_v113 on public.order_review_history_v113;
create policy review_history_own_v113 on public.order_review_history_v113 for select to authenticated using(owner_id=auth.uid());
create or replace function public.ks_sync_order_reviews_v113(batch jsonb)
returns table(review_key text,revision integer) language plpgsql security definer set search_path=pg_catalog,public as $$
declare x record; entry jsonb; u uuid:=auth.uid();
begin
 if u is null then raise exception 'login required'; end if;
 if jsonb_typeof(batch) is distinct from 'array' or jsonb_array_length(batch)>50 then raise exception 'invalid batch'; end if;
 for entry in select value from jsonb_array_elements(batch) loop
 -- Parse each row inside its own exception block; malformed records cannot block valid ones.
 begin
  select * into x from jsonb_to_record(entry) as t(review_key text,revision integer,channel text,kind text,reason text,impact text,amount bigint,order_id text,ordered_at timestamptz,status text,first_seen timestamptz,last_changed timestamptz);
  -- A restored local checkpoint can resend an older revision. ACK only identical history,
  -- never replace a newer current row or acknowledge a different payload.
  if exists (select 1 from public.order_review_history_v113 h where h.owner_id=u and h.review_key=x.review_key and h.revision=x.revision) then
   if exists (select 1 from public.order_review_history_v113 h where h.owner_id=u and h.review_key=x.review_key and h.revision=x.revision
     and row(h.channel,h.kind,h.reason,h.impact,h.amount,h.order_id,h.ordered_at,h.status,h.first_seen,h.last_changed)
         is not distinct from row(x.channel,x.kind,x.reason,x.impact,x.amount,x.order_id,x.ordered_at,x.status,x.first_seen,x.last_changed)) then
    return query select x.review_key,x.revision;
   end if;
   continue;
  end if;
  if x.first_seen>x.last_changed then raise exception 'invalid review chronology' using errcode='P0004'; end if;
  insert into public.order_review_v113 as r values(u,x.review_key,x.revision,x.channel,x.kind,x.reason,x.impact,x.amount,x.order_id,x.ordered_at,x.status,x.first_seen,x.last_changed)
  on conflict on constraint order_review_v113_pkey do update set revision=excluded.revision,reason=excluded.reason,impact=excluded.impact,amount=excluded.amount,order_id=excluded.order_id,ordered_at=excluded.ordered_at,status=excluded.status,last_changed=excluded.last_changed
  where r.revision<excluded.revision and r.channel=excluded.channel and r.kind=excluded.kind and r.first_seen=excluded.first_seen and r.last_changed<=excluded.last_changed;
  if not exists (select 1 from public.order_review_v113 r where r.owner_id=u and r.review_key=x.review_key and r.revision=x.revision
    and row(r.channel,r.kind,r.reason,r.impact,r.amount,r.order_id,r.ordered_at,r.status,r.first_seen,r.last_changed)
        is not distinct from row(x.channel,x.kind,x.reason,x.impact,x.amount,x.order_id,x.ordered_at,x.status,x.first_seen,x.last_changed)) then
   raise exception 'review revision conflict' using errcode='P0004';
  end if;
  insert into public.order_review_history_v113 values(u,x.review_key,x.revision,x.channel,x.kind,x.reason,x.impact,x.amount,x.order_id,x.ordered_at,x.status,x.first_seen,x.last_changed) on conflict do nothing;
  if not exists (select 1 from public.order_review_history_v113 h where h.owner_id=u and h.review_key=x.review_key and h.revision=x.revision
    and row(h.channel,h.kind,h.reason,h.impact,h.amount,h.order_id,h.ordered_at,h.status,h.first_seen,h.last_changed)
        is not distinct from row(x.channel,x.kind,x.reason,x.impact,x.amount,x.order_id,x.ordered_at,x.status,x.first_seen,x.last_changed)) then
   raise exception 'review history conflict' using errcode='P0004';
  end if;
  return query select x.review_key,x.revision;
 exception when assert_failure or check_violation or not_null_violation or data_exception then
  continue;
 end;
 end loop;
end $$;
revoke all on function public.ks_sync_order_reviews_v113(jsonb) from public,anon;
grant execute on function public.ks_sync_order_reviews_v113(jsonb) to authenticated;
commit;
