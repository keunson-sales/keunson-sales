-- V14.128: refresh masked diagnostic evidence without altering any sales records.
-- V14.127: sanitized diagnostics only, no full receipt, addresses, telephone or raw order identifiers.
begin;
create table if not exists public.order_review_receipt_v14127 (
 owner_id uuid not null,
 review_key text not null check(review_key ~ '^[0-9a-f]{64}$'),
 channel text not null check(channel in ('baemin','coupang','yogiyo','ddangyo','special','naver')),
 encoding text not null check(encoding in ('cp949','utf8','unknown')),
 error_code text not null check(error_code in ('not_receipt','missing_or_ambiguous_field','amount_review','not_pickup','not_customer','test','encoding','other','parsed')),
 byte_count integer not null check(byte_count between 0 and 65536),
 layout jsonb not null check(jsonb_typeof(layout)='array' and jsonb_array_length(layout)<=48 and octet_length(layout::text)<=16000),
 created_at timestamptz not null default now(),
 primary key(owner_id,review_key),
 foreign key(owner_id,review_key) references public.order_review_v113(owner_id,review_key) on delete cascade
);
alter table public.order_review_receipt_v14127 enable row level security;
revoke all on public.order_review_receipt_v14127 from public,anon,authenticated;
grant select on public.order_review_receipt_v14127 to authenticated;
drop policy if exists receipt_diag_read_v127 on public.order_review_receipt_v14127;
create policy receipt_diag_read_v127 on public.order_review_receipt_v14127 for select to authenticated using(owner_id=auth.uid() and owner_id=public.store_owner_id());
create or replace function public.ks_sync_receipt_diag_v14128(batch jsonb)
returns table(review_key text) language plpgsql security definer set search_path=pg_catalog,public as $$
declare u uuid:=auth.uid(); entry jsonb; x record; line jsonb; valid boolean;
begin
 if u is null or u is distinct from public.store_owner_id() then raise exception 'owner only'; end if;
 if jsonb_typeof(batch) is distinct from 'array' or jsonb_array_length(batch)>4 or octet_length(batch::text)>64000 then raise exception 'invalid batch'; end if;
 for entry in select value from jsonb_array_elements(batch) loop
  begin
   select * into x from jsonb_to_record(entry) as t(review_key text,channel text,encoding text,error_code text,byte_count integer,layout jsonb);
   if x.channel is distinct from 'special' or x.review_key is null or x.review_key !~ '^[0-9a-f]{64}$' or jsonb_typeof(x.layout) is distinct from 'array' or jsonb_array_length(x.layout)>48 or octet_length(x.layout::text)>16000 then continue; end if;
   valid:=true;
   for line in select value from jsonb_array_elements(x.layout) loop
    if jsonb_typeof(line) is distinct from 'array' or jsonb_array_length(line)<>4 then valid:=false;exit;end if;
    if jsonb_typeof(line->0) is distinct from 'number' or (line->>0) !~ '^[0-9]{1,3}$' or (line->>0)::integer not between 1 and 300 or jsonb_typeof(line->1) is distinct from 'string' or (line->>1) not in ('총 주문금액','총주문금액','총 결제금액','총결제금액','상품금액','상품매출','주문금액','주문합계','결제금액','할인금액','포장할인','즉시할인','쿠폰할인','쿠폰 - 본사발행','본사지원','플랫폼지원','배달비할인','배달요금','배달료','배달비','합계','소계','경기지역화폐','카드결제','현금결제','주문번호','주문NO','주문일자','주문일시','주문시간','주문접수시간','픽업번호','픽업시간','포장여부','주문유형','유형','배달특급','요기요','땡겨요','배달의민족','쿠팡이츠','네이버','[고객용]','[매장용]','영수증','포장주문','배달주문','메뉴명','메뉴','수량','금액','할인','쿠폰','결제','선결제','포장','픽업','가게배달','요기배달','재출력','취소','고객요청사항','배달주소','고객번호','기타') or jsonb_typeof(line->2) is distinct from 'string' or length(line->>2)>96 or (line->>2) !~ '^[KADX :.,+()/\-]*$' then valid:=false;exit;end if;
    if line->3 is distinct from 'null'::jsonb then
     if jsonb_typeof(line->3) is distinct from 'number' or (line->>3) !~ '^-?[0-9]{1,8}$' or abs((line->>3)::bigint)>10000000 or (line->>1) not in ('총 주문금액','총주문금액','총 결제금액','총결제금액','상품금액','상품매출','주문금액','주문합계','결제금액','할인금액','포장할인','즉시할인','쿠폰할인','쿠폰 - 본사발행','본사지원','플랫폼지원','배달비할인','배달요금','배달료','배달비','합계','소계','경기지역화폐','카드결제','현금결제','할인','쿠폰','결제') then valid:=false;exit;end if;
    end if;
   end loop;
   if not valid then continue;end if;
   perform 1 from public.order_review_v113 r where r.owner_id=u and r.review_key=x.review_key and r.channel=x.channel and r.kind='money' and r.status='open' for update;
   if not found then continue;end if;
   insert into public.order_review_receipt_v14127(owner_id,review_key,channel,encoding,error_code,byte_count,layout)
   values(u,x.review_key,x.channel,x.encoding,x.error_code,x.byte_count,x.layout)
   on conflict on constraint order_review_receipt_v14127_pkey do update set encoding=excluded.encoding,error_code=excluded.error_code,byte_count=excluded.byte_count,layout=excluded.layout,created_at=now()
   where order_review_receipt_v14127.channel=excluded.channel and row(order_review_receipt_v14127.encoding,order_review_receipt_v14127.error_code,order_review_receipt_v14127.byte_count,order_review_receipt_v14127.layout) is distinct from row(excluded.encoding,excluded.error_code,excluded.byte_count,excluded.layout);
   if exists(select 1 from public.order_review_receipt_v14127 d where d.owner_id=u and d.review_key=x.review_key and d.channel=x.channel and d.encoding=x.encoding and d.error_code=x.error_code and d.byte_count=x.byte_count and d.layout=x.layout) then return query select x.review_key;end if;
  exception when check_violation or not_null_violation or data_exception then continue;
  end;
 end loop;
end $$;
revoke all on function public.ks_sync_receipt_diag_v14128(jsonb) from public,anon,authenticated;
grant execute on function public.ks_sync_receipt_diag_v14128(jsonb) to authenticated;
create or replace function public.ks_delete_resolved_receipt_diag_v14127()
returns trigger language plpgsql security definer set search_path=pg_catalog,public as $$
begin
 if new.status='resolved' then delete from public.order_review_receipt_v14127 d where d.owner_id=new.owner_id and d.review_key=new.review_key;end if;
 return new;
end $$;
revoke all on function public.ks_delete_resolved_receipt_diag_v14127() from public,anon,authenticated;
drop trigger if exists receipt_diag_resolved_v127 on public.order_review_v113;
create trigger receipt_diag_resolved_v127 after update of status on public.order_review_v113 for each row when (new.status='resolved') execute function public.ks_delete_resolved_receipt_diag_v14127();
commit;
notify pgrst,'reload schema';
select to_regclass('public.order_review_receipt_v14127') is not null as diagnostic_table_ready,
to_regprocedure('public.ks_sync_receipt_diag_v14128(jsonb)') is not null as diagnostic_rpc_ready,
not has_function_privilege('anon','public.ks_sync_receipt_diag_v14128(jsonb)','execute') as anonymous_blocked;
