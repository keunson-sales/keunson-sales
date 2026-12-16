-- Allow one atomic V3 batch per owner, including multiple rows of that batch.
create extension if not exists btree_gist with schema extensions;
set local search_path=pg_catalog,public,extensions;
alter table public.ks_v3_baemin_reply_jobs_v1
 add constraint v3_reply_running_batch_excl exclude using gist (user_id with =, created_at with <>) where (state='running'),
 add constraint v3_reply_running_device_excl exclude using gist (user_id with =, device_id with <>) where (state='running'),
 add constraint v3_reply_running_start_excl exclude using gist (user_id with =, started_at with <>) where (state='running');
drop index public.v3_reply_one_running;
