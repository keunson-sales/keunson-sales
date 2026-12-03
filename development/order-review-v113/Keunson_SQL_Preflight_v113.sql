-- 큰손닭강정 V1.13 / V14.90 배포 전 진단 (읽기 전용, 한 번만 실행)
-- 데이터/설정/함수 변경 없음. 시스템 카탈로그만 조회, 고객 주문 내용은 조회하지 않음.
WITH wanted_functions(signature) AS (
 VALUES ('public.ks_sync_walkin_v110(jsonb)'),
        ('public.ks_sync_walkin_v111(jsonb)'),
        ('public.ks_report_walkin_v111(jsonb)'),
        ('public.ks_save_walkin_gap_v112(date,bigint,integer)'),
        ('public.ks_walkin_totals_v112(date,date)'),
        ('public.ks_fill_order_items_v1(jsonb)'),
        ('public.ks_sync_order_reviews_v113(jsonb)'),
        ('public.ks_walkin_review_totals_v113(date,date,uuid,integer)')
), functions_found AS (
 SELECT signature,to_regprocedure(signature) AS oid FROM wanted_functions
), wanted_tables(name) AS (
 VALUES ('printer_orders_v14'),('daily_sales'),('printer_adjustments_v16'),
        ('walkin_orders_v110'),('walkin_day_status_v111'),('walkin_legacy_gap_v112'),
        ('walkin_manual_backup_v112'),('order_review_v113'),('order_review_history_v113')
), tables_found AS (
 SELECT name,to_regclass('public.'||name) AS oid FROM wanted_tables
), report AS (
 SELECT '1_server'::text AS category,'PostgreSQL'::text AS item,true AS installed,
        jsonb_build_object('version',current_setting('server_version')) AS detail
 UNION ALL
 SELECT '2_rpc',f.signature,f.oid IS NOT NULL,
        CASE WHEN f.oid IS NULL THEN '{}'::jsonb ELSE jsonb_build_object(
          'result',pg_get_function_result(f.oid),
          'security_definer',p.prosecdef,
          'authenticated_execute',has_function_privilege('authenticated',f.oid,'EXECUTE'),
          'anon_execute',has_function_privilege('anon',f.oid,'EXECUTE'),
          'definition',CASE WHEN f.signature='public.ks_walkin_totals_v112(date,date)' THEN pg_get_functiondef(f.oid) ELSE NULL END
        ) END
 FROM functions_found f LEFT JOIN pg_catalog.pg_proc p ON p.oid=f.oid
 UNION ALL
 SELECT '3_table',t.name,t.oid IS NOT NULL,
        CASE WHEN t.oid IS NULL THEN '{}'::jsonb ELSE jsonb_build_object(
         'rls',c.relrowsecurity,
         'authenticated_select',has_table_privilege('authenticated',t.oid,'SELECT'),
         'anon_select',has_table_privilege('anon',t.oid,'SELECT'),
         'columns',(SELECT jsonb_object_agg(a.attname,format_type(a.atttypid,a.atttypmod)) FROM pg_catalog.pg_attribute a WHERE a.attrelid=t.oid AND a.attnum>0 AND NOT a.attisdropped),
         'policies',(SELECT coalesce(jsonb_agg(jsonb_build_object('name',p.policyname,'roles',p.roles,'command',p.cmd,'using',p.qual,'with_check',p.with_check)), '[]'::jsonb) FROM pg_catalog.pg_policies p WHERE p.schemaname='public' AND p.tablename=t.name)
        ) END
 FROM tables_found t LEFT JOIN pg_catalog.pg_class c ON c.oid=t.oid
)
SELECT category,item,installed,detail FROM report ORDER BY category,item;
