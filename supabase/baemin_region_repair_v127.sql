-- V1.27.0 region-only repair, authenticated owner and exact financial match.
grant update(region) on public.printer_orders_v14 to authenticated;
create or replace function public.ks_fill_baemin_regions_v127(p_rows jsonb)
returns table(order_id text, ordered_at timestamptz, region text)
language plpgsql security invoker set search_path = ''
as $$
declare u uuid := auth.uid();
begin
  if u is null then raise exception 'authentication required'; end if;
  if p_rows is null or jsonb_typeof(p_rows) <> 'array' or octet_length(p_rows::text)>16000 then raise exception 'invalid region batch'; end if;
  if jsonb_array_length(p_rows)>50 then raise exception 'region batch too large'; end if;
  if exists(select 1 from jsonb_to_recordset(p_rows) as x(order_id text, ordered_at timestamptz, gross bigint, discount bigint, paid bigint, tip bigint, region text) where x.order_id is null or x.order_id !~ '^[A-Z0-9]{8,25}$' or x.ordered_at is null or x.ordered_at < '2026-12-07 00:00:00+09'::timestamptz or x.region is null or x.region !~ '^[가-힣0-9]{1,15}동$' or x.gross is null or x.gross<=0 or x.discount is null or x.discount<0 or x.paid is null or x.paid<0) then raise exception 'invalid region row'; end if;
  if exists(select 1 from jsonb_to_recordset(p_rows) as x(order_id text, ordered_at timestamptz) group by x.order_id,x.ordered_at having count(*)>1) then raise exception 'duplicate region key'; end if;
  update public.printer_orders_v14 o set region=x.region
  from jsonb_to_recordset(p_rows) as x(order_id text, ordered_at timestamptz, gross bigint, discount bigint, paid bigint, tip bigint, region text)
  where o.owner_id=u and o.channel='baemin' and o.order_id=x.order_id and o.ordered_at=x.ordered_at and o.gross=x.gross and o.discount=x.discount and o.paid=x.paid and o.tip is not distinct from x.tip and (o.region is null or o.region='');
  return query select o.order_id::text,o.ordered_at,o.region::text
  from public.printer_orders_v14 o join jsonb_to_recordset(p_rows) as x(order_id text, ordered_at timestamptz, gross bigint, discount bigint, paid bigint, tip bigint, region text)
  on o.order_id=x.order_id and o.ordered_at=x.ordered_at
  where o.owner_id=u and o.channel='baemin' and o.gross=x.gross and o.discount=x.discount and o.paid=x.paid and o.tip is not distinct from x.tip and o.region=x.region;
end;
$$;
revoke all on function public.ks_fill_baemin_regions_v127(jsonb) from public,anon;
grant execute on function public.ks_fill_baemin_regions_v127(jsonb) to authenticated;
