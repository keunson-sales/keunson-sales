-- Stores owner preferences ONLY; never grants a delegated execution capability.
-- Apply in a reviewed migration; existing review queue and owner validation remain untouched.
begin;
create table if not exists public.ks_gpt_remote_preferences_v1 (
 owner_id uuid primary key references auth.users(id) on delete cascade,
 requested_scopes text[] not null default '{}'::text[],
 constraint ks_gpt_remote_scope_list_v1 check (
   cardinality(requested_scopes) <= 6
   and array_position(requested_scopes,null) is null
   and requested_scopes <@ array['status_read','ads_collect','reviews_collect','approved_replies','orders_collect','baemin_bid']::text[]
 )
);
alter table public.ks_gpt_remote_preferences_v1 enable row level security;
revoke all on public.ks_gpt_remote_preferences_v1 from public, anon, authenticated;
grant select, insert, update on public.ks_gpt_remote_preferences_v1 to authenticated;
create policy ks_gpt_remote_preferences_read_v1 on public.ks_gpt_remote_preferences_v1
 for select to authenticated using (owner_id=(select auth.uid()) and owner_id=(select public.store_owner_id()));
create policy ks_gpt_remote_preferences_insert_v1 on public.ks_gpt_remote_preferences_v1
 for insert to authenticated with check (owner_id=(select auth.uid()) and owner_id=(select public.store_owner_id()));
create policy ks_gpt_remote_preferences_update_v1 on public.ks_gpt_remote_preferences_v1
 for update to authenticated using (owner_id=(select auth.uid()) and owner_id=(select public.store_owner_id()))
 with check (owner_id=(select auth.uid()) and owner_id=(select public.store_owner_id()));
commit;