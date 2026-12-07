-- V14.136: Yogiyo shipped cancel compensation, merchant delivery fee separately.
alter table public.order_compensations_v1458 drop constraint if exists order_compensations_v1458_channel_check;
alter table public.order_compensations_v1458 add constraint order_compensations_v1458_channel_check check(channel in ('baemin','coupang','yogiyo'));
alter table public.order_compensations_v1458 add column if not exists delivery_fee bigint not null default 0 check(delivery_fee>=0);
alter table public.order_compensations_v1458 add column if not exists delivery_kind text;
-- Extend the live function, preserving its existing authentication and confirmed-sales guard.
do $m$
declare olddef text; f text;
begin
 olddef:=pg_get_functiondef('public.ks_compensation_v1458(text,text,timestamptz,text,text,bigint,date)'::regprocedure);
 f:=replace(olddef,'p_channel not in (''baemin'',''coupang'')','p_channel not in (''baemin'',''coupang'',''yogiyo'')');
 f:=replace(f,'p_action not in (''pending'',''appeal'',''approve'',''settle'',''reject'')','p_action not in (''pending'',''appeal'',''approve'',''settle'',''reject'',''approved_direct'')');
 f:=replace(f,'if p_action in (''pending'',''appeal'') then','if p_action in (''pending'',''appeal'',''approved_direct'') then');
 f:=replace(f,'v_status:=p_action;','v_status:=case when p_action=''approved_direct'' then ''approved'' else p_action end;');
 f:=replace(f,'values(u,p_channel,p_order_id,p_ordered_at,''restore'',''[보전 예정] ''||left(v_reason,480))','values(u,p_channel,p_order_id,p_ordered_at,''restore'',case when p_channel=''yogiyo'' and v_reason ~ ''(주소|허위|오주문|주문 부인|주문부인|주문 안|주문안)'' then ''[보전 예정][수요제외] '' else ''[보전 예정] '' end||left(v_reason,470))');
 f:=replace(f,'insert into public.order_compensations_v1458(owner_id,channel,order_id,ordered_at,gross,status,reason,adjustment_id)','insert into public.order_compensations_v1458(owner_id,channel,order_id,ordered_at,gross,status,reason,adjustment_id,delivery_fee,delivery_kind)');
 f:=replace(f,'values(u,p_channel,p_order_id,p_ordered_at,r.gross,v_status,v_reason,k);','values(u,p_channel,p_order_id,p_ordered_at,r.gross,v_status,v_reason,k,case when p_channel=''yogiyo'' and regexp_replace(coalesce(r.kind,''''),''[[:space:]]'','''',''g'') ~ ''(가게배달|매장배달|store_delivery)'' then greatest(0,coalesce(r.tip,0))+case when r.delivery_discount>0 and r.delivery_base=coalesce(r.tip,0)+r.delivery_discount then r.delivery_discount else 0 end else 0 end,r.kind);');
 f:=replace(f,'p_amount-c.gross*rate/100','p_amount-(c.gross+c.delivery_fee)*rate/100');
 if f=olddef or position('approved_direct' in f)=0 or position('c.gross+c.delivery_fee' in f)=0 or position('[수요제외]' in f)=0 or position('adjustment_id,delivery_fee,delivery_kind' in f)=0 then raise exception 'compensation migration anchors missing';end if;
 execute f;
end $m$;
notify pgrst,'reload schema';