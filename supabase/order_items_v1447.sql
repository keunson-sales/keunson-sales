begin;
alter table public.printer_orders_v14 add column if not exists items jsonb;
create or replace function public.ks_fill_order_items_v1(p_rows jsonb)
returns table(channel text,order_id text,ordered_at timestamptz)
language plpgsql security invoker set search_path=public as $$
begin
 if auth.uid() is null then raise exception 'login required'; end if;
 if jsonb_typeof(p_rows) is distinct from 'array' or jsonb_array_length(p_rows)>50 then raise exception 'invalid batch'; end if;
 return query
 with input as (
 select x.channel,x.order_id,x.ordered_at,x.gross,x.items
 from jsonb_to_recordset(p_rows) as x(channel text,order_id text,ordered_at timestamptz,gross bigint,items jsonb)
 where jsonb_typeof(x.items)='array' and octet_length(x.items::text)<=30000
 ), changed as (
 update public.printer_orders_v14 p set items=i.items from input i
 where p.owner_id=auth.uid() and p.channel=i.channel and p.order_id=i.order_id and p.ordered_at=i.ordered_at and p.gross=i.gross and p.items is null
 returning p.channel,p.order_id,p.ordered_at
 )
 select c.channel::text,c.order_id::text,c.ordered_at::timestamptz from changed c
 union
 select p.channel::text,p.order_id::text,p.ordered_at::timestamptz from public.printer_orders_v14 p join input i on p.channel=i.channel and p.order_id=i.order_id and p.ordered_at=i.ordered_at and p.gross=i.gross
 where p.owner_id=auth.uid() and p.items is not null;
end $$;
revoke all on function public.ks_fill_order_items_v1(jsonb) from public,anon;
grant execute on function public.ks_fill_order_items_v1(jsonb) to authenticated;
commit;