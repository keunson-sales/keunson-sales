-- V14.137: record actual monthly withholding remittances separately from gross wages.
create table if not exists public.hr_tax_payments_v14137 (
 user_id uuid not null references auth.users(id), payroll_month date not null check(extract(day from payroll_month)=1),
 paid_amount bigint check(paid_amount between 0 and 2147483647),
 updated_at timestamptz not null default now(),
 primary key(user_id,payroll_month)
);
alter table public.hr_tax_payments_v14137 enable row level security;
revoke all on public.hr_tax_payments_v14137 from public,anon,authenticated;
grant select,insert,update on public.hr_tax_payments_v14137 to authenticated;
create policy tax_payment_read_v14137 on public.hr_tax_payments_v14137 for select to authenticated using(user_id=(select public.store_owner_id()));
create policy tax_payment_insert_v14137 on public.hr_tax_payments_v14137 for insert to authenticated with check(user_id=(select auth.uid()) and user_id=(select public.store_owner_id()) and lower(coalesce(auth.jwt()->>'email',''))='fcorea@naver.com');
create policy tax_payment_update_v14137 on public.hr_tax_payments_v14137 for update to authenticated using(user_id=(select auth.uid()) and user_id=(select public.store_owner_id()) and lower(coalesce(auth.jwt()->>'email',''))='fcorea@naver.com') with check(user_id=(select auth.uid()) and user_id=(select public.store_owner_id()) and lower(coalesce(auth.jwt()->>'email',''))='fcorea@naver.com');
notify pgrst,'reload schema';