-- 034: mark_payment_paid v2 — correctness fixes and tier pricing rework.
--
-- Changes from v1 (027):
--
-- 1. Non-pending_payment orders (expired, cancelled): now creates a
--    refund row instead of silently skipping them.
--
-- 2. Amount mismatch: compare p_provider_amount_piastres (the amount
--    the provider actually charged) against payments.amount_piastres.
--    If they differ by more than 1 piastre (rounding), flag the payment
--    as 'amount_mismatch', create a refund for every order, and return
--    an error outcome rather than processing any orders as paid.
--
-- 3. Late payment: a payment arriving after a campaign's deadline is
--    treated as 'late_payment' and refunded regardless of campaign status.
--
-- 4. Tier pricing: DO NOT rewrite order_items.unit_price_piastres.
--    The row records what the customer was charged.
--    settle_campaign_tiers (026) already computes credit as
--    (order_item.unit_price_piastres - best_tier_price) * quantity.
--    That is correct — no change needed here.  Removing the in-flight
--    rewrite prevents a race where two simultaneous payments temporarily
--    see different tier prices and produce wrong credits.

CREATE OR REPLACE FUNCTION public.mark_payment_paid(
  p_payment_id              uuid,
  p_provider_event_id       text,
  p_raw_webhook             jsonb   DEFAULT NULL,
  -- Actual amount charged by the provider in piastres.
  -- NULL means "trust payments.amount_piastres" (backwards-compatible).
  p_provider_amount_piastres bigint  DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_payment  record;
  v_order    record;
  v_campaign record;
  v_qty      int;
  v_results  jsonb := '[]'::jsonb;
  v_outcome  jsonb;
BEGIN
  -- ── Lock the payment row ─────────────────────────────────────────────────
  SELECT * INTO v_payment
  FROM public.payments
  WHERE id = p_payment_id
  FOR UPDATE;

  IF v_payment.id IS NULL THEN
    RAISE EXCEPTION 'mark_payment_paid: payment % not found', p_payment_id;
  END IF;

  -- ── Idempotency ──────────────────────────────────────────────────────────
  IF v_payment.provider_event_id IS NOT NULL THEN
    IF v_payment.provider_event_id = p_provider_event_id THEN
      RETURN jsonb_build_object('status', 'already_processed');
    ELSE
      INSERT INTO public.payment_events
        (provider, provider_event_id, payment_id, event_type, raw_payload)
      VALUES
        (v_payment.provider, p_provider_event_id, p_payment_id,
         'duplicate_event', coalesce(p_raw_webhook, '{}'::jsonb))
      ON CONFLICT (provider_event_id) DO NOTHING;
      RETURN jsonb_build_object('status', 'already_processed');
    END IF;
  END IF;

  -- ── Amount mismatch check ────────────────────────────────────────────────
  IF p_provider_amount_piastres IS NOT NULL
     AND abs(p_provider_amount_piastres - v_payment.amount_piastres) > 1
  THEN
    -- Flag the payment and refund every order on it.
    UPDATE public.payments
    SET provider_event_id = p_provider_event_id,
        status            = 'amount_mismatch',
        raw_webhook       = coalesce(p_raw_webhook, raw_webhook),
        updated_at        = now()
    WHERE id = p_payment_id;

    INSERT INTO public.payment_events
      (provider, provider_event_id, payment_id, event_type, raw_payload)
    VALUES
      (v_payment.provider, p_provider_event_id, p_payment_id,
       'amount_mismatch', coalesce(p_raw_webhook, '{}'::jsonb))
    ON CONFLICT (provider_event_id) DO NOTHING;

    FOR v_order IN
      SELECT id, payment_id, total_piastres FROM public.orders
      WHERE payment_id = p_payment_id
    LOOP
      UPDATE public.orders SET status = 'refund_pending', updated_at = now()
      WHERE id = v_order.id;
      INSERT INTO public.refunds (order_id, payment_id, amount_piastres, reason)
      VALUES (v_order.id, p_payment_id, v_order.total_piastres, 'goodwill')
      ON CONFLICT DO NOTHING;
    END LOOP;

    RETURN jsonb_build_object(
      'status', 'amount_mismatch',
      'expected_piastres',  v_payment.amount_piastres,
      'received_piastres',  p_provider_amount_piastres
    );
  END IF;

  -- ── Stamp the payment ────────────────────────────────────────────────────
  UPDATE public.payments
  SET provider_event_id = p_provider_event_id,
      status            = 'paid',
      raw_webhook       = coalesce(p_raw_webhook, raw_webhook),
      updated_at        = now()
  WHERE id = p_payment_id;

  INSERT INTO public.payment_events
    (provider, provider_event_id, payment_id, event_type, raw_payload)
  VALUES
    (v_payment.provider, p_provider_event_id, p_payment_id,
     'payment_confirmed', coalesce(p_raw_webhook, '{}'::jsonb))
  ON CONFLICT (provider_event_id) DO NOTHING;

  -- ── Process every order on this payment ─────────────────────────────────
  FOR v_order IN
    SELECT * FROM public.orders
    WHERE payment_id = p_payment_id
    ORDER BY created_at
  LOOP
    -- ── Case A: order not in pending_payment (expired / cancelled / etc.)
    --    Previously these were silently skipped.  Now we refund them.
    IF v_order.status <> 'pending_payment' THEN
      INSERT INTO public.refunds (order_id, payment_id, amount_piastres, reason)
      VALUES (v_order.id, p_payment_id, v_order.total_piastres, 'late_payment')
      ON CONFLICT DO NOTHING;

      v_outcome := jsonb_build_object(
        'order_id', v_order.id,
        'outcome',  'refunded',
        'reason',   'order_not_pending',
        'order_status', v_order.status);
      v_results := v_results || v_outcome;
      CONTINUE;
    END IF;

    -- Lock the campaign.
    SELECT * INTO v_campaign
    FROM public.campaigns
    WHERE id = v_order.campaign_id
    FOR UPDATE;

    v_qty := 0;
    SELECT coalesce(sum(quantity), 0) INTO v_qty
    FROM public.order_items
    WHERE order_id = v_order.id;

    -- ── Case B: payment arrives after campaign deadline ──────────────────
    IF v_campaign.deadline IS NOT NULL AND now() > v_campaign.deadline THEN
      UPDATE public.orders SET status = 'refund_pending', updated_at = now()
      WHERE id = v_order.id;

      INSERT INTO public.refunds (order_id, payment_id, amount_piastres, reason)
      VALUES (v_order.id, p_payment_id, v_order.total_piastres, 'late_payment');

      v_outcome := jsonb_build_object(
        'order_id', v_order.id, 'outcome', 'refunded',
        'reason', 'past_deadline');
      v_results := v_results || v_outcome;
      CONTINUE;
    END IF;

    -- ── Case C: campaign no longer accepting ──────────────────────────────
    IF v_campaign.status NOT IN ('open', 'funded') THEN
      UPDATE public.orders SET status = 'refund_pending', updated_at = now()
      WHERE id = v_order.id;

      INSERT INTO public.refunds (order_id, payment_id, amount_piastres, reason)
      VALUES (v_order.id, p_payment_id, v_order.total_piastres, 'late_payment');

      v_outcome := jsonb_build_object(
        'order_id', v_order.id, 'outcome', 'refunded',
        'reason', 'late_payment');
      v_results := v_results || v_outcome;
      CONTINUE;
    END IF;

    -- ── Case D: cap would be exceeded ─────────────────────────────────────
    IF v_campaign.max_units IS NOT NULL
       AND v_campaign.paid_units + v_qty > v_campaign.max_units THEN
      UPDATE public.orders SET status = 'refund_pending', updated_at = now()
      WHERE id = v_order.id;

      INSERT INTO public.refunds (order_id, payment_id, amount_piastres, reason)
      VALUES (v_order.id, p_payment_id, v_order.total_piastres, 'cap_exceeded');

      v_outcome := jsonb_build_object(
        'order_id', v_order.id, 'outcome', 'refunded',
        'reason', 'cap_exceeded');
      v_results := v_results || v_outcome;
      CONTINUE;
    END IF;

    -- ── Case E: order is good — mark paid ────────────────────────────────
    -- Do NOT rewrite unit_price_piastres: settle_campaign_tiers uses the
    -- original charged price to compute wallet credit at close.
    UPDATE public.orders SET status = 'paid', updated_at = now()
    WHERE id = v_order.id;

    UPDATE public.campaigns
    SET paid_units = paid_units + v_qty, updated_at = now()
    WHERE id = v_campaign.id;

    v_campaign.paid_units := v_campaign.paid_units + v_qty;

    -- open → funded when threshold reached.
    IF v_campaign.status = 'open' AND v_campaign.paid_units >= v_campaign.min_units THEN
      UPDATE public.campaigns SET status = 'funded', updated_at = now()
      WHERE id = v_campaign.id;

      INSERT INTO public.campaign_events (campaign_id, event_type, payload)
      VALUES (v_campaign.id, 'funded',
              jsonb_build_object('paid_units', v_campaign.paid_units,
                                 'min_units',  v_campaign.min_units));
    END IF;

    -- funded → closed when cap reached.
    IF v_campaign.max_units IS NOT NULL
       AND v_campaign.paid_units >= v_campaign.max_units THEN
      UPDATE public.campaigns SET status = 'closed', updated_at = now()
      WHERE id = v_campaign.id;

      PERFORM public.settle_campaign_tiers(v_campaign.id);

      UPDATE public.coupon_redemptions cr
      SET status = 'consumed'
      WHERE cr.status = 'reserved'
        AND cr.order_id IN (
          SELECT id FROM public.orders WHERE campaign_id = v_campaign.id
        );

      INSERT INTO public.campaign_events (campaign_id, event_type, payload)
      VALUES (v_campaign.id, 'closed',
              jsonb_build_object('reason',     'max_units_reached',
                                 'paid_units', v_campaign.paid_units));
    END IF;

    v_outcome := jsonb_build_object(
      'order_id',   v_order.id,
      'outcome',    'paid',
      'paid_units', v_campaign.paid_units);
    v_results := v_results || v_outcome;
  END LOOP;

  RETURN jsonb_build_object('status', 'processed', 'orders', v_results);
END;
$$;

GRANT EXECUTE ON FUNCTION public.mark_payment_paid(uuid, text, jsonb, bigint) TO service_role;
-- Drop the old 3-arg overload to prevent ambiguity; the new function
-- accepts the same 3-arg call via DEFAULT NULL on p_raw_webhook AND
-- p_provider_amount_piastres, so callers with 2 or 3 args still work.
DROP FUNCTION IF EXISTS public.mark_payment_paid(uuid, text, jsonb);
