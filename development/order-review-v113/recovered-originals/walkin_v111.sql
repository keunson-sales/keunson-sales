-- Additive migration. No existing order or daily_sales row is deleted or replaced.
BEGIN;
ALTER TABLE public.walkin_orders_v110 ADD COLUMN IF NOT EXISTS items jsonb;
CREATE TABLE IF NOT EXISTS public.walkin_day_status_v111 (
 owner_id uuid NOT NULL REFERENCES auth.users(id),
 sale_date date NOT NULL,
 complete boolean NOT NULL,
 review_count integer NOT NULL CHECK(review_count>=0),
 collected_count integer NOT NULL CHECK(collected_count>=0),
 active_count integer NOT NULL CHECK(active_count>=0),
 active_sales bigint NOT NULL CHECK(active_sales>=0),
 checked_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(owner_id,sale_date)
);
ALTER TABLE public.walkin_day_status_v111 ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.walkin_day_status_v111 FROM PUBLIC,anon,authenticated;
GRANT SELECT ON public.walkin_day_status_v111 TO authenticated;
DROP POLICY IF EXISTS walkin_day_read_v111 ON public.walkin_day_status_v111;
CREATE POLICY walkin_day_read_v111 ON public.walkin_day_status_v111 FOR SELECT TO authenticated USING(owner_id=auth.uid());
CREATE OR REPLACE FUNCTION public.ks_sync_walkin_v111(batch jsonb)
RETURNS TABLE(order_id text,fingerprint text)
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE uid uuid:=auth.uid(); a record; detail jsonb;
BEGIN
 IF uid IS NULL THEN RAISE EXCEPTION 'authentication required'; END IF;
 IF pg_catalog.jsonb_typeof(batch) IS DISTINCT FROM 'array' OR pg_catalog.jsonb_array_length(batch)>50 THEN RAISE EXCEPTION 'invalid batch'; END IF;
 IF EXISTS(SELECT 1 FROM pg_catalog.jsonb_array_elements(batch) AS j(v)
 WHERE j.v ? 'items' AND (pg_catalog.jsonb_typeof(j.v->'items') IS DISTINCT FROM 'array' OR pg_catalog.octet_length((j.v->'items')::text)>32768)) THEN RAISE EXCEPTION 'invalid items'; END IF;
 FOR a IN SELECT x.order_id,x.fingerprint FROM public.ks_sync_walkin_v110(batch) AS x LOOP
  SELECT j.v->'items' INTO detail FROM pg_catalog.jsonb_array_elements(batch) AS j(v) WHERE j.v->>'order_id'=a.order_id;
  IF detail IS NOT NULL THEN
   UPDATE public.walkin_orders_v110 w SET items=detail WHERE w.owner_id=uid AND w.order_id=a.order_id AND w.fingerprint=a.fingerprint;
  END IF;
  order_id:=a.order_id; fingerprint:=a.fingerprint; RETURN NEXT;
 END LOOP;
END $$;
REVOKE ALL ON FUNCTION public.ks_sync_walkin_v111(jsonb) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.ks_sync_walkin_v111(jsonb) TO authenticated;
CREATE OR REPLACE FUNCTION public.ks_report_walkin_v111(batch jsonb)
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE uid uuid:=auth.uid(); n integer;
BEGIN
 IF uid IS NULL THEN RAISE EXCEPTION 'authentication required'; END IF;
 IF pg_catalog.jsonb_typeof(batch) IS DISTINCT FROM 'array' OR pg_catalog.jsonb_array_length(batch)>62 THEN RAISE EXCEPTION 'invalid batch'; END IF;
 INSERT INTO public.walkin_day_status_v111 AS d(owner_id,sale_date,complete,review_count,collected_count,active_count,active_sales,checked_at)
 SELECT uid,p.sale_date,
 p.review_count=0 AND p.collected_count=a.n AND p.active_count=a.active_n AND p.active_sales=a.sales,
 p.review_count,p.collected_count,p.active_count,p.active_sales,pg_catalog.now()
 FROM pg_catalog.jsonb_to_recordset(batch) AS p(sale_date date,review_count integer,collected_count integer,active_count integer,active_sales bigint)
 CROSS JOIN LATERAL (SELECT pg_catalog.count(*) AS n,pg_catalog.count(*) FILTER(WHERE w.state='active') AS active_n,COALESCE(pg_catalog.sum(w.sale) FILTER(WHERE w.state='active'),0) AS sales FROM public.walkin_orders_v110 w WHERE w.owner_id=uid AND w.ordered_at>=p.sale_date::timestamp AT TIME ZONE 'Asia/Seoul' AND w.ordered_at<(p.sale_date+1)::timestamp AT TIME ZONE 'Asia/Seoul') a
 WHERE p.sale_date>=DATE '2026-12-01' AND p.sale_date<=(pg_catalog.now() AT TIME ZONE 'Asia/Seoul')::date
 ON CONFLICT ON CONSTRAINT walkin_day_status_v111_pkey DO UPDATE SET complete=excluded.complete,review_count=excluded.review_count,collected_count=excluded.collected_count,active_count=excluded.active_count,active_sales=excluded.active_sales,checked_at=excluded.checked_at;
 GET DIAGNOSTICS n=ROW_COUNT; RETURN n;
END $$;
REVOKE ALL ON FUNCTION public.ks_report_walkin_v111(jsonb) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.ks_report_walkin_v111(jsonb) TO authenticated;
COMMIT;
SELECT 'walkin_v111' AS migration, to_regprocedure('public.ks_sync_walkin_v111(jsonb)') IS NOT NULL AS menu_rpc_ready, to_regprocedure('public.ks_report_walkin_v111(jsonb)') IS NOT NULL AS status_rpc_ready, (SELECT count(*) FROM public.walkin_orders_v110) AS received_orders;
-- Existing actual server totals, no write.
SELECT (ordered_at AT TIME ZONE 'Asia/Seoul')::date AS sale_date,source,count(*) FILTER(WHERE state='active') AS orders,COALESCE(sum(sale) FILTER(WHERE state='active'),0) AS sales,count(*) FILTER(WHERE state='cancelled') AS cancelled FROM public.walkin_orders_v110 GROUP BY 1,2 ORDER BY 1,2;
