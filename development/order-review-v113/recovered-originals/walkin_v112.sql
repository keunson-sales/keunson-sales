-- V1.12 reconciliation: legacy missing kiosk sales only, no overlap with new orders.
-- Additive. No DELETE, no writes to EasyPOS or existing sales tables.
BEGIN;
CREATE TABLE IF NOT EXISTS public.walkin_legacy_gap_v112 (
 owner_id uuid NOT NULL REFERENCES auth.users(id),
 sale_date date NOT NULL,
 missing_sales bigint NOT NULL CHECK (missing_sales > 0),
 missing_orders integer NOT NULL,
 updated_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(owner_id,sale_date),
 CHECK ((sale_date=DATE '2026-12-01' AND missing_orders=3) OR (sale_date=DATE '2026-12-02' AND missing_orders=4))
);
CREATE TABLE IF NOT EXISTS public.walkin_manual_backup_v112 (
 owner_id uuid NOT NULL REFERENCES auth.users(id),
 sale_date date NOT NULL,
 original_row jsonb NOT NULL,
 backed_up_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(owner_id,sale_date)
);
ALTER TABLE public.walkin_legacy_gap_v112 ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.walkin_manual_backup_v112 ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.walkin_legacy_gap_v112,public.walkin_manual_backup_v112 FROM PUBLIC,anon,authenticated;
GRANT SELECT ON public.walkin_legacy_gap_v112,public.walkin_manual_backup_v112 TO authenticated;
DROP POLICY IF EXISTS walkin_gap_read_v112 ON public.walkin_legacy_gap_v112;
CREATE POLICY walkin_gap_read_v112 ON public.walkin_legacy_gap_v112 FOR SELECT TO authenticated USING(owner_id=auth.uid());
DROP POLICY IF EXISTS walkin_backup_read_v112 ON public.walkin_manual_backup_v112;
CREATE POLICY walkin_backup_read_v112 ON public.walkin_manual_backup_v112 FOR SELECT TO authenticated USING(owner_id=auth.uid());
CREATE OR REPLACE FUNCTION public.ks_save_walkin_gap_v112(p_date date,p_sales bigint,p_orders integer)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE uid uuid:=auth.uid();
BEGIN
 IF uid IS NULL THEN RAISE EXCEPTION 'authentication required'; END IF;
 IF p_date IS NULL OR p_sales IS NULL OR p_sales<=0 OR p_orders IS NULL OR NOT ((p_date=DATE '2026-12-01' AND p_orders=3) OR (p_date=DATE '2026-12-02' AND p_orders=4)) THEN RAISE EXCEPTION 'invalid legacy gap'; END IF;
 INSERT INTO public.walkin_manual_backup_v112(owner_id,sale_date,original_row)
 SELECT uid,d.sale_date,pg_catalog.to_jsonb(d) FROM public.daily_sales d WHERE d.user_id=uid AND d.sale_date=p_date AND d.channel='walkin'
 ON CONFLICT(owner_id,sale_date) DO NOTHING;
 INSERT INTO public.walkin_legacy_gap_v112(owner_id,sale_date,missing_sales,missing_orders)
 VALUES(uid,p_date,p_sales,p_orders)
 ON CONFLICT(owner_id,sale_date) DO UPDATE SET missing_sales=excluded.missing_sales,missing_orders=excluded.missing_orders,updated_at=pg_catalog.now();
 RETURN true;
END $$;
REVOKE ALL ON FUNCTION public.ks_save_walkin_gap_v112(date,bigint,integer) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.ks_save_walkin_gap_v112(date,bigint,integer) TO authenticated;
CREATE OR REPLACE FUNCTION public.ks_walkin_totals_v112(p_from date,p_to date)
RETURNS TABLE(sale_date date,complete boolean,review_count integer,collected_count bigint,active_count bigint,active_sales bigint,checked_at timestamptz,pos_sales bigint,pos_orders bigint,kiosk_sales bigint,kiosk_orders bigint,missing_sales bigint,missing_orders integer,expected_missing integer)
LANGUAGE sql STABLE SECURITY INVOKER SET search_path='' AS $$
 WITH bounds AS (SELECT GREATEST(p_from,DATE '2026-12-01') AS lo,LEAST(p_to,(pg_catalog.now() AT TIME ZONE 'Asia/Seoul')::date) AS hi WHERE p_from IS NOT NULL AND p_to IS NOT NULL AND auth.uid() IS NOT NULL),
 days AS (SELECT (b.lo+i)::date AS dt FROM bounds b CROSS JOIN LATERAL pg_catalog.generate_series(0,b.hi-b.lo) AS s(i)),
 actual AS (SELECT (w.ordered_at AT TIME ZONE 'Asia/Seoul')::date AS dt,
 COUNT(*) AS n,COUNT(*) FILTER(WHERE w.state='active') AS active_n,
 COALESCE(SUM(w.sale) FILTER(WHERE w.state='active'),0)::bigint AS sales,
 COALESCE(SUM(w.sale) FILTER(WHERE w.state='active' AND w.source='pos'),0)::bigint AS ps,
 COUNT(*) FILTER(WHERE w.state='active' AND w.source='pos') AS pn,
 COALESCE(SUM(w.sale) FILTER(WHERE w.state='active' AND w.source='kiosk'),0)::bigint AS ks,
 COUNT(*) FILTER(WHERE w.state='active' AND w.source='kiosk') AS kn
 FROM public.walkin_orders_v110 w CROSS JOIN bounds b
 WHERE w.owner_id=auth.uid() AND w.ordered_at>=b.lo::timestamp AT TIME ZONE 'Asia/Seoul' AND w.ordered_at<(b.hi+1)::timestamp AT TIME ZONE 'Asia/Seoul' GROUP BY 1),
 combined AS (SELECT d.dt,CASE d.dt WHEN DATE '2026-12-01' THEN 3 WHEN DATE '2026-12-02' THEN 4 ELSE 0 END AS expected,
 s.review_count AS rc,s.checked_at AS stamp,s.collected_count AS reported_n,s.active_count AS reported_active,s.active_sales AS reported_sales,
 COALESCE(a.n,0) AS n,COALESCE(a.active_n,0) AS an,COALESCE(a.sales,0) AS amt,
 COALESCE(a.ps,0) AS ps,COALESCE(a.pn,0) AS pn,COALESCE(a.ks,0) AS ks,COALESCE(a.kn,0) AS kn,g.missing_sales AS ms,g.missing_orders AS mn
 FROM days d LEFT JOIN actual a ON a.dt=d.dt LEFT JOIN public.walkin_day_status_v111 s ON s.owner_id=auth.uid() AND s.sale_date=d.dt
 LEFT JOIN public.walkin_legacy_gap_v112 g ON g.owner_id=auth.uid() AND g.sale_date=d.dt)
 SELECT dt,COALESCE(rc=expected AND reported_n=n AND reported_active=an AND reported_sales=amt AND (expected=0 OR (mn=expected AND ms>0)),false),
 CASE WHEN rc IS NULL THEN 1 ELSE GREATEST(rc-CASE WHEN mn=expected AND ms>0 THEN expected ELSE 0 END,0) END,
 n+COALESCE(mn,0),an+COALESCE(mn,0),amt+COALESCE(ms,0),stamp,ps,pn,ks,kn,ms,mn,expected
 FROM combined ORDER BY dt;
$$;
REVOKE ALL ON FUNCTION public.ks_walkin_totals_v112(date,date) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.ks_walkin_totals_v112(date,date) TO authenticated;
COMMIT;
SELECT 'walkin_v112' AS migration,
 to_regprocedure('public.ks_save_walkin_gap_v112(date,bigint,integer)') IS NOT NULL AS save_ready,
 to_regprocedure('public.ks_walkin_totals_v112(date,date)') IS NOT NULL AS totals_ready,
 (SELECT count(*) FROM public.walkin_legacy_gap_v112) AS saved_gaps;
