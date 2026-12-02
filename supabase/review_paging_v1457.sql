-- V14.57 Review paging and conditional transfer. No existing rows are changed.
begin;
create or replace function public.ks_review_date_v1457(p_text text)
returns date language plpgsql immutable strict security invoker set search_path = pg_catalog as $$
declare m text[];
begin
 m:=regexp_match(p_text,'^([0-9]{4})[^0-9]+([0-9]{1,2})[^0-9]+([0-9]{1,2})');
 if m is null then return null; end if;
 return make_date(m[1]::int,m[2]::int,m[3]::int);
exception when datetime_field_overflow or invalid_datetime_format then return null;
end $$;

create or replace function public.ks_review_page_v1457(
 p_owner uuid, p_platform text, p_filter text default 'all', p_search text default '',
 p_offset integer default 0, p_known jsonb default '{}'::jsonb, p_stats boolean default true
) returns jsonb
language sql stable security invoker set search_path = pg_catalog, public as $$
with all_rows as materialized (
 select r.review_id::text as id, r.created_at_text as sort_date, r.rating,
   not r.answered and ((now() at time zone 'Asia/Seoul')::date-public.ks_review_date_v1457(r.created_at_text)) between 0 and 29 as pending,
   (r.rating<5 or coalesce(r.contents,'') ~ '불만|실망|별로|맛없|맛 없|누락|오배송|늦었|늦게|차갑|식었|딱딱|눅눅|짜요|너무 짜|냄새|이물|환불|아쉽|불친절|안 왔|안왔|부족|질겨|질기|배달.*문제|배달.*문자|다시는|안 익|덜 익|상했'
     or strpos(coalesce(r.reply_draft,''),'[사장님 확인 필요]')>0) and r.review_checked_at is null as needs_check,
   r.review_checked_at is not null as done,
   case when jsonb_typeof(to_jsonb(r.image_urls))='array' then jsonb_array_length(to_jsonb(r.image_urls))>0 else false end as photo,
   ''::text as reply_status, false as unknown_recent,
   lower(coalesce(r.nickname,'')||' '||coalesce(r.contents,'')) as search_text,
   jsonb_build_object('review_id',r.review_id,'nickname',r.nickname,'rating',r.rating,'contents',r.contents,'created_at_text',r.created_at_text,'answered',r.answered,'image_urls',r.image_urls,'reply_draft',r.reply_draft,'reply_approved',r.reply_approved,'reply_updated_at',r.reply_updated_at,'reply_original',r.reply_original,'review_checked_at',r.review_checked_at) as payload
 from public.store_baemin_reviews r where p_platform='baemin' and r.user_id=p_owner
 union all
 select r.review_key::text,r.review_date::text,r.rating,r.reply_status='unanswered',false,false,false,r.reply_status,
   r.reply_status='unknown' and coalesce((now() at time zone 'Asia/Seoul')::date-public.ks_review_date_v1457(r.review_date::text)<30,true),
   lower(coalesce(r.nickname,'')||' '||coalesce(r.review_text,'')||' '||coalesce(r.order_number,'')),
   jsonb_build_object('review_key',r.review_key,'review_date',r.review_date,'nickname',r.nickname,'rating',r.rating,'review_text',r.review_text,'order_number',r.order_number,'reply_status',r.reply_status,'reply_candidate',r.reply_candidate,'reply_draft',r.reply_draft,'reply_approved',r.reply_approved,'src_order_count',r.source_data->'order_count','src_menu',r.source_data->'menu','src_order_date',r.source_data->'order_date','src_delivery_type',r.source_data->'delivery_type','src_image_urls',r.source_data->'image_urls')
 from public.store_coupang_reviews r where p_platform='coupang' and r.user_id=p_owner
), filtered as materialized (
 select * from all_rows
 where (case p_filter when 'all' then true when 'pending' then pending when 'check' then needs_check
   when 'done' then done when 'low' then rating<=3 when 'photo' then photo
   when 'unanswered' then reply_status='unanswered' when 'candidate' then reply_status='candidate'
   when 'unknown' then unknown_recent else false end)
   and strpos(search_text,lower(coalesce(p_search,'')))>0
), page_rows as (
 select id,sort_date,payload,md5(payload::text) as hash from filtered
 order by sort_date desc,id desc offset greatest(0,coalesce(p_offset,0)) limit 50
)
select jsonb_build_object(
 'matching',(select count(*) from filtered),
 'stats',case when p_stats then (select jsonb_build_object('total',count(*),'rating',avg(rating),'pending',count(*) filter(where pending),'check',count(*) filter(where needs_check),'done',count(*) filter(where done),'unknown',count(*) filter(where unknown_recent),'candidate',count(*) filter(where reply_status='candidate')) from all_rows) else null end,
 'rows',coalesce((select jsonb_agg(jsonb_build_object('id',id,'hash',hash,'data',case when coalesce(p_known,'{}'::jsonb)->>id=hash then null else payload end) order by sort_date desc,id desc) from page_rows),'[]'::jsonb)
);
$$;
revoke all on function public.ks_review_date_v1457(text) from public, anon;
grant execute on function public.ks_review_date_v1457(text) to authenticated;
revoke all on function public.ks_review_page_v1457(uuid,text,text,text,integer,jsonb,boolean) from public, anon;
grant execute on function public.ks_review_page_v1457(uuid,text,text,text,integer,jsonb,boolean) to authenticated;
commit;
notify pgrst, 'reload schema';
