-- V14.211 Baemin customer-pattern decisions; owner-scoped RLS.
create table public.ks_baemin_review_groups_v14211 (
 user_id uuid not null references auth.users(id) on delete cascade,
 nickname text not null check (char_length(nickname) between 1 and 200),
 decisions jsonb not null default '{"groups":[],"excluded":[]}'::jsonb check (jsonb_typeof(decisions)='object' and octet_length(decisions::text)<=50000),
 updated_at timestamptz not null default now(),
 primary key(user_id,nickname)
);
alter table public.ks_baemin_review_groups_v14211 enable row level security;
revoke all on public.ks_baemin_review_groups_v14211 from public,anon,authenticated;
grant select,insert,update on public.ks_baemin_review_groups_v14211 to authenticated;
create policy own_select on public.ks_baemin_review_groups_v14211 for select to authenticated using ((select auth.uid())=user_id);
create policy own_insert on public.ks_baemin_review_groups_v14211 for insert to authenticated with check ((select auth.uid())=user_id and (select auth.jwt()->>'email')='fcorea@naver.com');
create policy own_update on public.ks_baemin_review_groups_v14211 for update to authenticated using ((select auth.uid())=user_id and (select auth.jwt()->>'email')='fcorea@naver.com') with check ((select auth.uid())=user_id and (select auth.jwt()->>'email')='fcorea@naver.com');