-- 027: mark_payment_paid — the money-critical function.
-- Idempotent (guarded by payments.provider_event_id), row-locked,
-- marks ALL orders linked to one payment in a single transaction.
CREATE OR REPLACE FUNCTION public.mark_payment_paid(
  p_payment_id uuid,
  p_provider_event_id text,
  p_raw_webhook jsonb DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_payment record;
  v_order record;
  v_campaign record;
  v_item record;
  v_qty int;
  v_results jsonb := '[]'::jsonb;
  v_outcome jsonb;
BEGIN
  -- Lock the payment row: concurrent duplicate webhook processing
  -- serialises here.
  SELECT * INTO v_payment
  FROM public.payments
  WHERE id = p_payment_id
  FOR UPDATE;

  IF v_payment.id IS NULL THEN
    RAISE EXCEPTION 'mark_payment_paid: payment % not found', p_payment_id;
  END IF;

  -- Idempotency: already processed with this or another event id.
  IF v_payment.provider_event_id IS NOT NULL THEN
    IF v_payment.provider_event_id = p_provider_event_id THEN
      RETURN jsonb_build_object('status', 'already_processed');
    ELSE
      -- A different event id on an already-processed payment:
      -- ignore (provider quirk), but keep the audit event.
      INSERT INTO public.payment_events
        (provider, provider_event_id, payment_id, event_type, raw_payload)
      VALUES
        (v_payment.provider, p_provider_event_id, p_payment_id,
         'duplicate_event', coalesce(p_raw_webhook, '{}'::jsonb))
      ON CONFLICT (provider_event_id) DO NOTHING;

      RETURN jsonb_build_object('status', 'already_processed');
    END IF;
  END IF;

  -- Stamp the payment: this webhook is now the confirmed one.
  UPDATE public.payments
  SET provider_event_id = p_provider_event_id,
      status = 'paid',
      raw_webhook = coalesce(p_raw_webhook, raw_webhook),
      updated_at = now()
  WHERE id = p_payment_id;

  INSERT INTO public.payment_events
    (provider, provider_event_id, payment_id, event_type, raw_payload)
  VALUES
    (v_payment.provider, p_provider_event_id, p_payment_id,
     'payment_confirmed', coalesce(p_raw_webhook, '{}'::jsonb))
  ON CONFLICT (provider_event_id) DO NOTHING;

  -- Process every pending order on this payment. A multi-campaign
  -- payment where one campaign closed mid-checkout refunds that
  -- order and proceeds with the rest.
  FOR v_order IN
    SELECT * FROM public.orders
    WHERE payment_id = p_payment_id
      AND status = 'pending_payment'
    ORDER BY created_at
  LOOP
    -- Lock the campaign of this order.
    SELECT * INTO v_campaign
    FROM public.campaigns
    WHERE id = v_order.campaign_id
    FOR UPDATE;

    v_qty := 0;
    SELECT coalesce(sum(quantity), 0) INTO v_qty
    FROM public.order_items
    WHERE order_id = v_order.id;

    -- Case 1: campaign no longer accepting (closed/failed/cancelled
    -- or past lifecycle) -> refund the whole order.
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

    -- Case 2: cap would be exceeded -> refund the whole order.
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

    -- Case 3: the order is good. Mark paid and apply tier snapshot.
    UPDATE public.orders SET status = 'paid', updated_at = now()
    WHERE id = v_order.id;

    -- Snapshot the current tier price onto the order item if the
    -- campaign tier has already been reached (price drop in effect).
    FOR v_item IN
      SELECT id, unit_price_piastres FROM public.order_items
      WHERE order_id = v_order.id
      FOR UPDATE
    LOOP
      UPDATE public.order_items
      SET unit_price_piastres = least(
            v_item.unit_price_piastres,
            public.best_tier_price(v_campaign.id, v_campaign.paid_units + v_qty)
          ),
          line_total_piastres = least(
            v_item.unit_price_piastres,
            public.best_tier_price(v_campaign.id, v_campaign.paid_units + v_qty)
          ) * (SELECT quantity FROM public.order_items WHERE id = v_item.id)
      WHERE id = v_item.id;
    END LOOP;

    UPDATE public.campaigns
    SET paid_units = paid_units + v_qty,
        updated_at = now()
    WHERE id = v_campaign.id;

    v_campaign.paid_units := v_campaign.paid_units + v_qty;

    -- Threshold reached: open -> funded.
    IF v_campaign.status = 'open' AND v_campaign.paid_units >= v_campaign.min_units THEN
      UPDATE public.campaigns
      SET status = 'funded', updated_at = now()
      WHERE id = v_campaign.id;

      INSERT INTO public.campaign_events (campaign_id, event_type, payload)
      VALUES (v_campaign.id, 'funded',
              jsonb_build_object('paid_units', v_campaign.paid_units,
                                 'min_units', v_campaign.min_units));
    END IF;

    -- Cap reached: close now, settle tiers, consume coupon slots.
    IF v_campaign.max_units IS NOT NULL AND v_campaign.paid_units >= v_campaign.max_units THEN
      UPDATE public.campaigns
      SET status = 'closed', updated_at = now()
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
              jsonb_build_object('reason', 'max_units_reached',
                                 'paid_units', v_campaign.paid_units));
    END IF;

    v_outcome := jsonb_build_object(
      'order_id', v_order.id, 'outcome', 'paid',
      'paid_units', v_campaign.paid_units);
    v_results := v_results || v_outcome;
  END LOOP;

  RETURN jsonb_build_object('status', 'processed', 'orders', v_results);
END;
$$;

GRANT EXECUTE ON FUNCTION public.mark_payment_paid(uuid, text, jsonb) TO service_role;
