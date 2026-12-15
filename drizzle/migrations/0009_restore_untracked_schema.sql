ALTER TABLE public.user_preferences
  ADD COLUMN IF NOT EXISTS crush_matcher boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS haptics boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS ui_sounds boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS notification_preferences jsonb NOT NULL DEFAULT '{}'::jsonb;

CREATE OR REPLACE FUNCTION public.creator_usd_summary()
RETURNS jsonb
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = public
AS $$
  WITH mine AS (
    SELECT source, state, net_amount, currency, created_at
    FROM public.creator_earnings
    WHERE user_id = (select auth.uid())
  ),
  usd AS (
    SELECT * FROM mine WHERE currency = 'USD' AND state IN ('pending','available','paid')
  )
  SELECT jsonb_build_object(
    'currency', 'USD',
    'totals', jsonb_build_object(
      'total', COALESCE((SELECT sum(net_amount) FROM usd), 0),
      'thisMonth', COALESCE((SELECT sum(net_amount) FROM usd WHERE created_at >= date_trunc('month', now())), 0),
      'pending', COALESCE((SELECT sum(net_amount) FROM usd WHERE state = 'pending'), 0),
      'available', COALESCE((SELECT sum(net_amount) FROM usd WHERE state = 'available'), 0),
      'paid', COALESCE((SELECT sum(net_amount) FROM usd WHERE state = 'paid'), 0)
    ),
    'bySource', COALESCE((SELECT jsonb_object_agg(source, total) FROM (SELECT source::text AS source, sum(net_amount) AS total FROM usd GROUP BY source) s), '{}'::jsonb),
    'nonUsdCount', (SELECT count(*) FROM mine WHERE currency <> 'USD')
  );
$$;

REVOKE ALL ON FUNCTION public.creator_usd_summary() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.creator_usd_summary() TO authenticated, service_role;