-- V14.169: Remove application daily cap; keep attempts and existing owner-scoped lock and forecast results.
ALTER TABLE public.ks_ai_forecast_daily_v1 DROP CONSTRAINT ks_ai_forecast_daily_v1_attempts_check;
ALTER TABLE public.ks_ai_forecast_daily_v1 ADD CONSTRAINT ks_ai_forecast_daily_v1_attempts_check CHECK (attempts >= 0);
CREATE OR REPLACE FUNCTION public.ks_ai_forecast_v1(p_action text, p_ticket uuid DEFAULT NULL::uuid, p_result jsonb DEFAULT NULL::jsonb, p_legacy_attempts integer DEFAULT 0)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  u uuid := auth.uid();
  d date := (now() at time zone 'Asia/Seoul')::date;
  month_end date := (date_trunc('month', d::timestamp) + interval '1 month - 1 day')::date;
  rec public.ks_ai_forecast_daily_v1%rowtype;
  new_ticket uuid;
  k text;
  v jsonb;
  factor numeric;
  is_direct boolean := false;
  reason text;
  total_dates integer := 0;
  pending boolean;
  detail jsonb;
  baseline jsonb;
  past jsonb := '[]'::jsonb;
begin
  if u is null then raise exception 'authentication required'; end if;
  if p_action is null or p_action not in ('get','reserve','finish','fail','import') then
    raise exception 'invalid forecast action';
  end if;
  if p_action in ('finish','import') then
    if p_result is null or jsonb_typeof(p_result) <> 'object'
      or octet_length(p_result::text) > 12000 then
      raise exception 'invalid forecast payload';
    end if;
    is_direct := coalesce(p_result->>'method','') = 'independent';
    if is_direct then
      if p_action <> 'finish' or coalesce(jsonb_typeof(p_result->'sales'),'') <> 'object' then
        raise exception 'invalid independent forecast';
      end if;
      for k,v in select key,value from jsonb_each(p_result->'sales') loop
        if k !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' or k < d::text or k > month_end::text
          or jsonb_typeof(v) <> 'number' then raise exception 'invalid forecast date or sales'; end if;
        if (k::date)::text <> k then raise exception 'invalid forecast date'; end if;
        factor := (v #>> '{}')::numeric;
        if factor < 0 or factor > 100000000 or factor <> trunc(factor) then
          raise exception 'invalid forecast sales amount';
        end if;
        total_dates := total_dates+1;
      end loop;
      reason := left(coalesce(p_result->>'reason',''),400);
      detail := p_result->'detail';
      if detail is not null and (jsonb_typeof(detail) <> 'object' or octet_length(detail::text) > 6000) then raise exception 'invalid forecast detail'; end if;
      baseline := p_result->'baseline_today';
      if baseline is not null and (jsonb_typeof(baseline) <> 'number' or (baseline #>> '{}')::numeric < 0 or (baseline #>> '{}')::numeric > 100000000 or (baseline #>> '{}')::numeric <> trunc((baseline #>> '{}')::numeric)) then raise exception 'invalid forecast baseline'; end if;
      p_result := jsonb_build_object('method','independent','sales',p_result->'sales','reason',reason,
        'time',to_char(now() at time zone 'Asia/Seoul','HH24:MI')) ||
        case when detail is not null then jsonb_build_object('detail',detail) else '{}'::jsonb end ||
        case when baseline is not null then jsonb_build_object('baseline_today',baseline) else '{}'::jsonb end;
    else
      if coalesce(jsonb_typeof(p_result->'factors'),'') <> 'object' then
        raise exception 'invalid legacy forecast';
      end if;
      for k,v in select key,value from jsonb_each(p_result->'factors') loop
        if k !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' or k < d::text or k > month_end::text
          or jsonb_typeof(v) <> 'number' then raise exception 'invalid forecast date or factor'; end if;
        if (k::date)::text <> k then raise exception 'invalid forecast date'; end if;
        factor := (v #>> '{}')::numeric;
        if factor < 0.8 or factor > 1.2 then raise exception 'invalid forecast factor'; end if;
        total_dates := total_dates+1;
      end loop;
      reason := left(coalesce(p_result->>'reason',''),400);
      p_result := jsonb_build_object('method','legacy','factors',p_result->'factors','reason',reason,
        'time',to_char(now() at time zone 'Asia/Seoul','HH24:MI'));
    end if;
    if total_dates <> month_end-d+1 then raise exception 'incomplete forecast days'; end if;
  end if;
  if p_action = 'get' then
    select * into rec from public.ks_ai_forecast_daily_v1
      where owner_id=u and forecast_date=d;
    -- Only the authenticated owner's last successful same-day prediction; bounded to 30 dates.
    select coalesce(jsonb_agg(jsonb_build_object('date',forecast_date,'ai',result->'sales'->(forecast_date::text),'base',result->'baseline_today','locked',coalesce(result->'detail'->>'targetPolicy'='fixed_v14147',false)) order by forecast_date),'[]'::jsonb) into past
      from public.ks_ai_forecast_daily_v1
      where owner_id=u and forecast_date>=d-30 and forecast_date<d and result->>'method'='independent'
        and jsonb_typeof(result->'sales'->(forecast_date::text))='number';
    if rec.owner_id is null then return jsonb_build_object('schema_version',2,'daily_limit',null::integer,'detail_version',1,'date',d,'attempts',0,'result',null,'pending',false,'history',past); end if;
  else
    insert into public.ks_ai_forecast_daily_v1(owner_id,forecast_date)
      values(u,d) on conflict (owner_id,forecast_date) do nothing;
    select * into rec from public.ks_ai_forecast_daily_v1
      where owner_id=u and forecast_date=d for update;
    pending := rec.ticket is not null and rec.reserved_at > now()-interval '5 minutes';
    if p_action='reserve' then
      if pending then raise exception 'forecast already running'; end if;
      new_ticket := gen_random_uuid();
      update public.ks_ai_forecast_daily_v1 set attempts=attempts+1,ticket=new_ticket,reserved_at=now()
        where owner_id=u and forecast_date=d returning * into rec;
    elsif p_action='finish' or p_action='fail' then
      if p_ticket is null or rec.ticket is distinct from p_ticket then raise exception 'forecast ticket expired'; end if;
      if p_action='finish' then
        -- Preserve the first successful V14.147 full-day prediction and its evidence.
        -- A pre-upgrade result is retained until a successful new-format prediction.
        if rec.result->'detail'->>'targetPolicy' = 'fixed_v14147'
           and rec.result->>'method'='independent' then
          if not is_direct then raise exception 'cannot replace fixed forecast with legacy forecast'; end if;
          p_result := jsonb_set(p_result, ARRAY['sales',d::text],rec.result->'sales'->(d::text),true);
          p_result := jsonb_set(p_result,'{detail}',rec.result->'detail',true);
          if rec.result ? 'baseline_today' then
            p_result := jsonb_set(p_result,'{baseline_today}',rec.result->'baseline_today',true);
          else p_result := p_result - 'baseline_today'; end if;
        end if;
        update public.ks_ai_forecast_daily_v1 set result=p_result,updated_at=now(),ticket=null,reserved_at=null
          where owner_id=u and forecast_date=d returning * into rec;
      else
        update public.ks_ai_forecast_daily_v1 set ticket=null,reserved_at=null
          where owner_id=u and forecast_date=d returning * into rec;
      end if;
    elsif p_action='import' then
      -- Adopt a same-day legacy V14.30 result without another Gemini request.
      -- Existing server attempts/results always win.
      if rec.attempts=0 and rec.result is null and p_legacy_attempts between 1 and 2 then
        update public.ks_ai_forecast_daily_v1 set attempts=p_legacy_attempts,result=p_result,updated_at=now()
          where owner_id=u and forecast_date=d returning * into rec;
      end if;
    end if;
  end if;
  return jsonb_build_object('schema_version',2,'daily_limit',null::integer,'detail_version',1,'date',d,'attempts',rec.attempts,'result',rec.result,'history',past,
    'pending',coalesce(rec.ticket is not null and rec.reserved_at>now()-interval '5 minutes',false),
    'ticket',new_ticket);
end;
$function$
;
