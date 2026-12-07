create or replace function public.ks_sync_menu_diag_v14141(batch jsonb)
returns table(review_key text) language plpgsql security definer set search_path=pg_catalog,public as $$
declare u uuid:=auth.uid(); entry jsonb; x record; line jsonb; valid boolean;
begin
 if u is null or u is distinct from public.store_owner_id() then raise exception 'owner only'; end if;
 if jsonb_typeof(batch) is distinct from 'array' or jsonb_array_length(batch)>4 or octet_length(batch::text)>64000 then raise exception 'invalid batch'; end if;
 for entry in select value from jsonb_array_elements(batch) loop
  begin
   select * into x from jsonb_to_record(entry) as t(review_key text,channel text,encoding text,error_code text,byte_count integer,layout jsonb);
   if x.review_key is null or x.review_key !~ '^[0-9a-f]{64}$' or jsonb_typeof(x.layout) is distinct from 'array' or jsonb_array_length(x.layout)>48 or octet_length(x.layout::text)>16000 then continue; end if;
   valid:=true;
   for line in select value from jsonb_array_elements(x.layout) loop
    if jsonb_typeof(line) is distinct from 'array' or jsonb_array_length(line)<>4 then valid:=false;exit;end if;
    if jsonb_typeof(line->0) is distinct from 'number' or (line->>0) !~ '^[0-9]{1,3}$' or (line->>0)::integer not between 1 and 300 or jsonb_typeof(line->1) is distinct from 'string' or (line->>1) not in ('총 주문금액','총주문금액','총 결제금액','총결제금액','상품금액','상품매출','주문금액','주문합계','결제금액','할인금액','포장할인','즉시할인','쿠폰할인','쿠폰 - 본사발행','본사지원','플랫폼지원','배달비할인','배달요금','배달료','배달비','합계','소계','경기지역화폐','카드결제','현금결제','주문번호','주문NO','주문일자','주문일시','주문시간','주문접수시간','픽업번호','픽업시간','포장여부','주문유형','유형','배달특급','요기요','땡겨요','배달의민족','쿠팡이츠','네이버','[고객용]','[매장용]','영수증','포장주문','배달주문','메뉴명','메뉴','수량','금액','할인','쿠폰','결제','선결제','포장','픽업','가게배달','요기배달','재출력','취소','고객요청사항','배달주소','고객번호','기타') or jsonb_typeof(line->2) is distinct from 'string' or length(line->>2)>96 or (line->>2) !~ '^[KADX :.,+()/\-]*$' then valid:=false;exit;end if;
    if line->3 is distinct from 'null'::jsonb then
     if jsonb_typeof(line->3) is distinct from 'number' or (line->>3) !~ '^-?[0-9]{1,8}$' or abs((line->>3)::bigint)>10000000 or (line->>1) not in ('총 주문금액','총주문금액','총 결제금액','총결제금액','상품금액','상품매출','주문금액','주문합계','결제금액','할인금액','포장할인','즉시할인','쿠폰할인','쿠폰 - 본사발행','본사지원','플랫폼지원','배달비할인','배달요금','배달료','배달비','합계','소계','경기지역화폐','카드결제','현금결제','할인','쿠폰','결제') then valid:=false;exit;end if;
    end if;
   end loop;
   if not valid then continue;end if;
   perform 1 from public.order_review_v113 r where r.owner_id=u and r.review_key=x.review_key and r.channel=x.channel and r.channel='baemin' and r.kind='menu' and r.status='open' for update;
   if not found then continue;end if;
   insert into public.order_review_receipt_v14127(owner_id,review_key,channel,encoding,error_code,byte_count,layout)
   values(u,x.review_key,x.channel,x.encoding,x.error_code,x.byte_count,x.layout)
   on conflict on constraint order_review_receipt_v14127_pkey do nothing;
   if exists(select 1 from public.order_review_receipt_v14127 d where d.owner_id=u and d.review_key=x.review_key and d.channel=x.channel) then return query select x.review_key;end if;
  exception when check_violation or not_null_violation or data_exception then continue;
  end;
 end loop;
end $$;
revoke all on function public.ks_sync_menu_diag_v14141(jsonb) from public,anon,authenticated;
grant execute on function public.ks_sync_menu_diag_v14141(jsonb) to authenticated;

notify pgrst,'reload schema';
