CREATE OR REPLACE FUNCTION public.ks_yogiyo_sync_v14189(p_rows jsonb)
 RETURNS integer
 LANGUAGE plpgsql
 SET search_path TO 'pg_catalog', 'public'
AS $function$
declare v_count integer; v_uid uuid := auth.uid();
begin
 if v_uid is null or v_uid is distinct from public.store_owner_id() or lower(coalesce(auth.jwt()->>'email','')) <> 'fcorea@naver.com' then raise exception '관리자 로그인 필요' using errcode='42501'; end if;
 if p_rows is null or jsonb_typeof(p_rows)<>'array' or jsonb_array_length(p_rows)>3000 then raise exception '수집 목록 확인'; end if;
 insert into public.store_yogiyo_reviews as old(user_id,review_id,review_date,nickname,rating,review_text,menu,photo_count,reply_status,reply_text,reply_date,warnings)
 select v_uid,x.id,x.review_date,left(coalesce(x.nickname,''),200),x.rating,left(coalesce(x.review_text,''),10000),left(coalesce(x.menu,''),20000),greatest(0,coalesce(x.photo_count,0)),x.reply_status,case when x.reply_status='unanswered' then '' else left(coalesce(x.reply_text,''),1000) end,case when x.reply_status='unanswered' then null else x.reply_date end,coalesce(x.warnings,'[]'::jsonb)
 from jsonb_to_recordset(p_rows) as x(id text,review_date date,nickname text,rating smallint,review_text text,menu text,photo_count integer,reply_status text,reply_text text,reply_date date,warnings jsonb)
 on conflict(user_id,review_id) do update set
 review_date=coalesce(excluded.review_date,old.review_date),nickname=coalesce(nullif(excluded.nickname,''),old.nickname),rating=coalesce(excluded.rating,old.rating),review_text=excluded.review_text,menu=coalesce(nullif(excluded.menu,''),old.menu),photo_count=excluded.photo_count,reply_status=excluded.reply_status,reply_text=excluded.reply_text,reply_date=excluded.reply_date,warnings=excluded.warnings,updated_at=now()
 where (old.reply_status<>'answered' or excluded.reply_status='answered' or (excluded.reply_status='unanswered' and excluded.warnings='[]'::jsonb and exists(select 1 from jsonb_array_elements(p_rows) as j(value) where j.value->>'id'=excluded.review_id and j.value->'delete_confirmed'='true'::jsonb)))
 and (old.review_date,old.nickname,old.rating,old.review_text,old.menu,old.photo_count,old.reply_status,old.reply_text,old.reply_date,old.warnings) is distinct from
 (coalesce(excluded.review_date,old.review_date),coalesce(nullif(excluded.nickname,''),old.nickname),coalesce(excluded.rating,old.rating),excluded.review_text,coalesce(nullif(excluded.menu,''),old.menu),excluded.photo_count,excluded.reply_status,excluded.reply_text,excluded.reply_date,excluded.warnings);
 get diagnostics v_count=row_count;return v_count;
end $function$;
