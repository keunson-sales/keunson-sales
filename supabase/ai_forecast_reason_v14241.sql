-- Owner-only, read-only access for historical forecast explanation. No ticket or other fields granted.
begin;
grant select(owner_id,forecast_date,result) on public.ks_ai_forecast_daily_v1 to authenticated;
drop policy if exists ks_ai_forecast_owner_reason241 on public.ks_ai_forecast_daily_v1;
create policy ks_ai_forecast_owner_reason241 on public.ks_ai_forecast_daily_v1 for select to authenticated using (owner_id=(select auth.uid()));
commit;
