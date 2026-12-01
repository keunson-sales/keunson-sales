-- V14.32: Shared daily Gemini forecast, with an atomic per-account KST daily quota.
-- Run once in the keunson-sales project's Supabase SQL Editor.
-- Does not modify existing tables, billing, cron, or AI functions.
begin;
create table if not exists public.ks_ai_forecast_daily_v1 (
  owner_id uuid not null,
  forecast_date date not null,
  attempts integer not null default 0 check (attempts between 0 and 2),
  ticket uuid,
  reserved_at timestamptz,
  result jsonb,
  updated_at timestamptz,
  primary key (owner_id, forecast_date)
);
alter table public.ks_ai_forecast_daily_v1 enable row level security;
revoke all on table public.ks_ai_forecast_daily_v1 from public, anon, authenticated;

create or replace function public.ks_ai_forecast_v1(
  p_action text,
  p_ticket uuid default null,
  p_result jsonb default null,
  p_legacy_attempts integer default 0
) returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  u uuid := auth.uid();
  d date := (now() at time zone 'Asia/Seoul')::date;
  month_end date := (date_trunc('month', d::timestamp) + interval '1 month - 1 day')::date;
  rec public.ks_ai_forecast_daily_v1%rowtype;
  new_ticket uuid;
  k text;
  v jsonb;
  factor numeric;
  reason text;
  total_dates integer := 0;
  pending boolean;
begin
  if u is null then raise exception 'authentication required'; end if;
  if p_action is null or p_action not in ('get','reserve','finish','fail','import') then
    raise exception 'invalid forecast action';
  end if;
  if p_action in ('finish','import') then
    if p_result is null or jsonb_typeof(p_result) <> 'object'
      or octet_length(p_result::text) > 12000
      or coalesce(jsonb_typeof(p_result->'factors'),'') <> 'object' then
      raise exception 'invalid forecast payload';
    end if;
    for k,v in select key,value from jsonb_each(p_result->'factors') loop
      if k !~ '^\d{4}-\d{2}-\d{2}$' or k < d::text or k > month_end::text
        or jsonb_typeof(v) <> 'number' then raise exception 'invalid forecast date or factor'; end if;
      if (k::date)::text <> k then raise exception 'invalid forecast date'; end if;
      factor := (v #>> '{}')::numeric;
      if factor < 0.8 or factor > 1.2 then raise exception 'invalid forecast factor'; end if;
      total_dates := total_dates+1;
    end loop;
    if total_dates <> month_end-d+1 then raise exception 'incomplete forecast days'; end if;
    reason := left(coalesce(p_result->>'reason',''),400);
    p_result := jsonb_build_object('factors',p_result->'factors','reason',reason,
      'time',to_char(now() at time zone 'Asia/Seoul','HH24:MI'));
  end if;
  if p_action = 'get' then
    select * into rec from public.ks_ai_forecast_daily_v1
      where owner_id=u and forecast_date=d;
    if not found then return jsonb_build_object('date',d,'attempts',0,'result',null,'pending',false); end if;
  else
    insert into public.ks_ai_forecast_daily_v1(owner_id,forecast_date)
      values(u,d) on conflict (owner_id,forecast_date) do nothing;
    select * into rec from public.ks_ai_forecast_daily_v1
      where owner_id=u and forecast_date=d for update;
    pending := rec.ticket is not null and rec.reserved_at > now()-interval '5 minutes';
    if p_action='reserve' then
      if pending then raise exception 'forecast already running'; end if;
      if rec.attempts>=2 then raise exception 'daily forecast limit reached'; end if;
      new_ticket := gen_random_uuid();
      update public.ks_ai_forecast_daily_v1 set attempts=attempts+1,ticket=new_ticket,reserved_at=now()
        where owner_id=u and forecast_date=d returning * into rec;
    elsif p_action='finish' or p_action='fail' then
      if p_ticket is null or rec.ticket is distinct from p_ticket then raise exception 'forecast ticket expired'; end if;
      if p_action='finish' then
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
  return jsonb_build_object('date',d,'attempts',rec.attempts,'result',rec.result,
    'pending',coalesce(rec.ticket is not null and rec.reserved_at>now()-interval '5 minutes',false),
    'ticket',new_ticket);
end;
$$;
revoke all on function public.ks_ai_forecast_v1(text,uuid,jsonb,integer) from public, anon, authenticated;
grant execute on function public.ks_ai_forecast_v1(text,uuid,jsonb,integer) to authenticated;
notify pgrst, 'reload schema';
commit;
