-- 028: close_expired_campaigns — deadline sweep.
-- open + >= min  -> closed (settle tiers, consume coupon slots)
-- open + < min   -> failed (refund every paid order, RELEASE coupon slots)
-- funded + past  -> closed (settle tiers, consume coupon slots)
CREATE OR REPLACE FUNCTION public.close_expired_campaigns()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_campaign record;
  v_order record;
  v_closed int := 0;
  v_failed int := 0;
BEGIN
  FOR v_campaign IN
    SELECT * FROM public.campaigns
    WHERE deadline < now()
      AND status IN ('open', 'funded')
    ORDER BY deadline
  LOOP
    -- Re-check under lock (mark_payment_paid may have just changed it).
    SELECT * INTO v_campaign
    FROM public.campaigns
    WHERE id = v_campaign.id
    FOR UPDATE;

    IF v_campaign.status NOT IN ('open', 'funded') THEN
      CONTINUE;
    END IF;

    IF v_campaign.status = 'funded' THEN
      -- Funded and past the deadline: close, settle, consume.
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
              jsonb_build_object('reason', 'deadline_reached',
                                  'paid_units', v_campaign.paid_units));
      v_closed := v_closed + 1;

    ELSIF v_campaign.paid_units >= v_campaign.min_units THEN
      -- Open but at/over minimum: treat as closed.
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
              jsonb_build_object('reason', 'deadline_reached',
                                 'paid_units', v_campaign.paid_units));
      v_closed := v_closed + 1;

    ELSE
      -- Below minimum: fail the campaign, refund every paid order,
      -- and RELEASE the coupon slots (the whole campaign failed).
      UPDATE public.campaigns SET status = 'failed', updated_at = now()
      WHERE id = v_campaign.id;

      FOR v_order IN
        SELECT id FROM public.orders
        WHERE campaign_id = v_campaign.id
          AND status IN ('paid', 'in_production', 'shipped',
                         'out_for_delivery', 'delivered',
                         'return_requested', 'returned')
      LOOP
        -- Refund each paid order in full.
        PERFORM public.create_full_refund(v_order.id, 'campaign_failed');
      END LOOP;

      -- Refund orders already stuck in refund_pending as well.
      FOR v_order IN
        SELECT id, payment_id, total_piastres FROM public.orders
        WHERE campaign_id = v_campaign.id
          AND status = 'refund_pending'
      LOOP
        INSERT INTO public.refunds (order_id, payment_id, amount_piastres, reason)
        VALUES (v_order.id, v_order.payment_id, v_order.total_piastres, 'campaign_failed')
        ON CONFLICT DO NOTHING;
      END LOOP;

      UPDATE public.coupon_redemptions cr
      SET status = 'released'
      WHERE cr.status = 'reserved'
        AND cr.order_id IN (
          SELECT id FROM public.orders WHERE campaign_id = v_campaign.id
        );

      INSERT INTO public.campaign_events (campaign_id, event_type, payload)
      VALUES (v_campaign.id, 'failed',
              jsonb_build_object('paid_units', v_campaign.paid_units,
                                 'min_units', v_campaign.min_units));
      v_failed := v_failed + 1;
    END IF;
  END LOOP;

  RETURN jsonb_build_object('closed', v_closed, 'failed', v_failed);
END;
$$;

GRANT EXECUTE ON FUNCTION public.close_expired_campaigns() TO service_role;
