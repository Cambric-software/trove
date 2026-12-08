-- 026: tier pricing helpers — best tier resolution and settlement
-- as wallet credit at close
CREATE OR REPLACE FUNCTION public.best_tier_price(
  p_campaign_id uuid,
  p_paid_units int
)
RETURNS bigint
LANGUAGE sql
STABLE
AS $$
  -- Lowest price among tiers whose threshold the campaign reached.
  -- Falls back to the campaign base price when no tier qualifies.
  SELECT coalesce(
    (SELECT min(unit_price_piastres)
     FROM public.campaign_price_tiers t
     WHERE t.campaign_id = p_campaign_id
       AND t.min_units <= p_paid_units),
    c.unit_price_piastres
  )
  FROM public.campaigns c
  WHERE c.id = p_campaign_id;
$$;

-- Called when a campaign closes (deadline reached, cap reached, or
-- admin close). Credits every paid order the difference between the
-- snapshot unit price and the best tier price, as store credit.
-- Idempotent: guarded by campaigns.tiers_settled.
CREATE OR REPLACE FUNCTION public.settle_campaign_tiers(
  p_campaign_id uuid
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_campaign record;
  v_best bigint;
  v_order record;
  v_item record;
  v_diff bigint;
  v_total bigint;
BEGIN
  SELECT * INTO v_campaign
  FROM public.campaigns
  WHERE id = p_campaign_id
  FOR UPDATE;

  IF v_campaign.id IS NULL THEN
    RAISE EXCEPTION 'settle_campaign_tiers: campaign % not found', p_campaign_id;
  END IF;

  IF v_campaign.tiers_settled THEN
    RETURN;                                -- already settled (idempotent)
  END IF;

  v_best := public.best_tier_price(p_campaign_id, v_campaign.paid_units);

  FOR v_order IN
    SELECT o.id, o.profile_id
    FROM public.orders o
    WHERE o.campaign_id = p_campaign_id
      AND o.status = 'paid'
  LOOP
    v_total := 0;
    FOR v_item IN
      SELECT quantity, unit_price_piastres
      FROM public.order_items
      WHERE order_id = v_order.id
    LOOP
      v_diff := v_item.unit_price_piastres - v_best;
      IF v_diff > 0 THEN
        v_total := v_total + (v_diff * v_item.quantity);
      END IF;
    END LOOP;

    IF v_total > 0 THEN
      PERFORM public.wallet_credit(
        v_order.profile_id,
        v_total,
        'tier_settlement',
        p_campaign_id,
        'فرق سعر الطبقة بعد إغلاق الحملة',
        'Tier price difference credited after campaign close'
      );
    END IF;
  END LOOP;

  UPDATE public.campaigns
  SET tiers_settled = true
  WHERE id = p_campaign_id;
END;
$$;
