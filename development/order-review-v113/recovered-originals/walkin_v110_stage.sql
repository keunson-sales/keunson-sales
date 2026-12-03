-- V1.10.0 STEP 1: isolated staging only. Supabase SQL Editor.
-- Existing daily_sales, printer_orders_v14, adjustments and other data untouched.
-- No activation of web totals; no data migration, no test sales inserted.
BEGIN;
CREATE TABLE IF NOT EXISTS public.walkin_orders_v110 (
 owner_id uuid NOT NULL REFERENCES auth.users(id),
 order_id text NOT NULL,
 ordered_at timestamptz NOT NULL,
 source text NOT NULL CHECK (source IN ('pos','kiosk')),
 state text NOT NULL CHECK (state IN ('active','cancelled')),
 sale bigint NOT NULL CHECK (sale > 0),
 card bigint NOT NULL CHECK (card >= 0),
 cash bigint NOT NULL CHECK (cash >= 0),
 fingerprint text NOT NULL CHECK (fingerprint ~ '^[0-9a-f]{64}$'),
 PRIMARY KEY (owner_id,order_id),
 CHECK (card+cash=sale),
 CHECK ((source='pos' AND order_id ~ '^POS:[0-9]{8}:01:[0-9]+$') OR (source='kiosk' AND order_id ~ '^KIOSK:[0-9]{8}:02:[0-9]+$')),
 CHECK (ordered_at >= '2026-12-01 00:00:00+09'::timestamptz)
);
ALTER TABLE public.walkin_orders_v110 ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.walkin_orders_v110 FROM PUBLIC,anon,authenticated;
GRANT SELECT ON public.walkin_orders_v110 TO authenticated;
DROP POLICY IF EXISTS walkin_read_v110 ON public.walkin_orders_v110;
CREATE POLICY walkin_read_v110 ON public.walkin_orders_v110 FOR SELECT TO authenticated USING (owner_id=auth.uid());
CREATE INDEX IF NOT EXISTS walkin_owner_date_v110 ON public.walkin_orders_v110(owner_id,ordered_at);
CREATE OR REPLACE FUNCTION public.ks_sync_walkin_v110(batch jsonb)
RETURNS TABLE(order_id text,fingerprint text)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE uid uuid := auth.uid();
BEGIN
 IF uid IS NULL THEN RAISE EXCEPTION 'authentication required'; END IF;
 IF pg_catalog.jsonb_typeof(batch) IS DISTINCT FROM 'array' THEN RAISE EXCEPTION 'array required'; END IF;
 IF pg_catalog.jsonb_array_length(batch)>50 THEN RAISE EXCEPTION 'batch limit'; END IF;
 IF EXISTS (SELECT 1 FROM pg_catalog.jsonb_array_elements(batch) AS j(value) WHERE j.value->>'channel' IS DISTINCT FROM 'walkin') THEN RAISE EXCEPTION 'invalid channel'; END IF;
 RETURN QUERY
 INSERT INTO public.walkin_orders_v110 AS w(owner_id,order_id,ordered_at,source,state,sale,card,cash,fingerprint)
 SELECT uid,p.order_id,p.ordered_at,p.source,p.state,p.sale,p.card,p.cash,p.fingerprint
 FROM pg_catalog.jsonb_to_recordset(batch) AS p(order_id text,ordered_at timestamptz,source text,state text,sale bigint,card bigint,cash bigint,fingerprint text,channel text)
 ON CONFLICT ON CONSTRAINT walkin_orders_v110_pkey DO UPDATE SET state=excluded.state,sale=excluded.sale,card=excluded.card,cash=excluded.cash,fingerprint=excluded.fingerprint
 WHERE w.ordered_at=excluded.ordered_at AND w.source=excluded.source AND (w.state<>'cancelled' OR excluded.state='cancelled')
 RETURNING w.order_id,w.fingerprint;
END $$;
REVOKE ALL ON FUNCTION public.ks_sync_walkin_v110(jsonb) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.ks_sync_walkin_v110(jsonb) TO authenticated;
COMMIT;
-- No customer data, no order inserts. Confirmation only.
SELECT 'walkin_v110_stage' AS migration,
 to_regclass('public.walkin_orders_v110') IS NOT NULL AS table_ready,
 to_regprocedure('public.ks_sync_walkin_v110(jsonb)') IS NOT NULL AS rpc_ready,
 (SELECT relrowsecurity FROM pg_class WHERE oid=to_regclass('public.walkin_orders_v110')) AS rls_enabled,
 (SELECT count(*) FROM public.walkin_orders_v110) AS staged_orders,
 has_table_privilege('authenticated','public.walkin_orders_v110','INSERT') AS direct_insert_allowed,
 has_function_privilege('anon','public.ks_sync_walkin_v110(jsonb)','EXECUTE') AS anonymous_rpc_allowed;
