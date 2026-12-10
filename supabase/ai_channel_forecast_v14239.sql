-- V14.239: immutable first shared channel forecasts. Existing data is not backfilled.
begin;
create table if not exists public.ks_ai_channel_forecast_v14239 (
 owner_id uuid not null references auth.users(id) on delete cascade,
 forecast_date date not null,
 provider text not null check(provider in ('gemini','gpt')),
 total bigint not null check(total between 0 and 100000000),
 baemin bigint not null check(baemin>=0), coupang bigint not null check(coupang>=0),
 yogiyo bigint not null check(yogiyo>=0), ddangyo bigint not null check(ddangyo>=0),
 delivery_special bigint not null check(delivery_special>=0), naver bigint not null check(naver>=0),
 walkin bigint not null check(walkin>=0),
 source text not null check(source in ('gemini_first_shared','gpt_first','gpt_first_shared')),
 captured_at timestamptz not null default now(),
 primary key(owner_id,provider,forecast_date),
 check(total=baemin+coupang+yogiyo+ddangyo+delivery_special+naver+walkin),
 check((provider='gemini' and source='gemini_first_shared') or (provider='gpt' and source in ('gpt_first','gpt_first_shared')))
);
alter table public.ks_ai_channel_forecast_v14239 enable row level security;
revoke all on public.ks_ai_channel_forecast_v14239 from public,anon,authenticated;
grant select,insert on public.ks_ai_channel_forecast_v14239 to authenticated,service_role;
drop policy if exists ks_ai_channel_owner_read239 on public.ks_ai_channel_forecast_v14239;
create policy ks_ai_channel_owner_read239 on public.ks_ai_channel_forecast_v14239 for select to authenticated using(owner_id=(select auth.uid()));
drop policy if exists ks_ai_channel_owner_insert239 on public.ks_ai_channel_forecast_v14239;
create policy ks_ai_channel_owner_insert239 on public.ks_ai_channel_forecast_v14239 for insert to authenticated with check(owner_id=(select auth.uid()) and provider='gemini' and source='gemini_first_shared' and forecast_date=(now() at time zone 'Asia/Seoul')::date);
CREATE OR REPLACE FUNCTION public.ks_capture_gpt_channels_v14239()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare f jsonb; c jsonb; k text; v numeric; t numeric; a bigint[]:=array[]::bigint[]; keys text[]:=array['baemin','coupang','yogiyo','ddangyo','delivery_special','naver','walkin'];
begin
 if new.first_forecast_sales is null or new.brief_date < (now() at time zone 'Asia/Seoul')::date then return new; end if;
 if tg_op='UPDATE' and old.first_forecast_sales is not null then return new; end if;
 f:=new.payload->'forecast'; c:=coalesce(f->'channels',f->'channel_daily'->(new.brief_date::text));
 if jsonb_typeof(f->'sales') is distinct from 'number' or jsonb_typeof(c) is distinct from 'object' then return new; end if;
 t:=(f->>'sales')::numeric;
 if t<>new.first_forecast_sales or t<0 or t>100000000 or t<>trunc(t) then return new; end if;
 foreach k in array keys loop
  if jsonb_typeof(c->k) is distinct from 'number' then return new; end if;
  v:=(c->>k)::numeric;
  if v<0 or v>100000000 or v<>trunc(v) then return new; end if;
  a:=array_append(a,v::bigint);
 end loop;
 if t<>a[1]+a[2]+a[3]+a[4]+a[5]+a[6]+a[7] then return new; end if;
 insert into public.ks_ai_channel_forecast_v14239(owner_id,forecast_date,provider,total,baemin,coupang,yogiyo,ddangyo,delivery_special,naver,walkin,source)
 values(new.owner_id,new.brief_date,'gpt',t::bigint,a[1],a[2],a[3],a[4],a[5],a[6],a[7],'gpt_first') on conflict do nothing;
 return new;
end;$function$;
revoke all on function public.ks_capture_gpt_channels_v14239() from public,anon,authenticated;
drop trigger if exists ks_capture_gpt_channels239 on public.ks_gpt_briefings_v1;
create trigger ks_capture_gpt_channels239 after insert or update of first_forecast_sales,payload on public.ks_gpt_briefings_v1 for each row execute function public.ks_capture_gpt_channels_v14239();
commit;
