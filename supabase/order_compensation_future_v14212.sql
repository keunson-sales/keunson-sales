-- V14.212: permit confirmed future deposit dates without changing ownership,
-- amount validation, revenue calculations, status constraints or existing data.
-- Future settled records are displayed as scheduled and excluded from actual-to-date
-- totals by the application until the Korean deposit date arrives.
do $future212$
declare f text; sig regprocedure; old_part text; new_part text; changed integer:=0;
begin
 for sig,old_part in
  select * from (values
   ('public.ks_compensation_v1458(text,text,timestamptz,text,text,bigint,date)'::regprocedure,' or p_deposit_date>(now() at time zone ''Asia/Seoul'')::date'),
   ('public.ks_recook_v14102(uuid,text,text,text,timestamptz,text,text,bigint,date)'::regprocedure,' or p_deposit_date>(now() at time zone ''Asia/Seoul'')::date'),
   ('public.ks_coupang_resend_v14134(text,text,text,bigint,date)'::regprocedure,' or p_deposit_date>today')
  ) as t(sig,old_part)
 loop
  f:=pg_get_functiondef(sig);
  new_part:=' or not isfinite(p_deposit_date) or p_deposit_date>date ''9999-12-31''';
  if position(old_part in f)=0 then
   if position(new_part in f)=0 then raise exception 'Unexpected payment validation: %',sig; end if;
  else
   if length(f)-length(replace(f,old_part,''))<>length(old_part) then raise exception 'Multiple date guards: %',sig; end if;
   execute replace(f,old_part,new_part);
   changed:=changed+1;
  end if;
 end loop;
 raise notice 'Future deposit date guards updated: %',changed;
end $future212$;
