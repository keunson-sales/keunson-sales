begin;
create table if not exists public.ks_menu_mapping (
 user_id uuid not null references auth.users(id) on delete cascade,
 channel text not null check(channel in ('baemin','coupang','yogiyo','ddangyo','special','naver')),
 original_name text not null check(length(original_name) between 1 and 500),
 canonical_name text not null check(length(canonical_name) between 1 and 200),
 primary key(user_id,channel,original_name)
);
alter table public.ks_menu_mapping enable row level security;
revoke all on public.ks_menu_mapping from anon;
grant select,insert,update,delete on public.ks_menu_mapping to authenticated;
drop policy if exists ks_menu_mapping_owner on public.ks_menu_mapping;
create policy ks_menu_mapping_owner on public.ks_menu_mapping for all to authenticated using(auth.uid()=user_id) with check(auth.uid()=user_id);
commit;