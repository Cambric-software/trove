-- 029: create_full_refund helper (used by campaign failure, admin
-- cancel, and customer cancel) and cancel_order_by_customer.
CREATE OR REPLACE FUNCTION public.create_full_refund(
  p_order_id uuid,
  p_reason text
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_order record;
  v_refund_id uuid;
BEGIN
  SELECT * INTO v_order FROM public.orders
  WHERE id = p_order_id;

  IF v_order.id IS NULL THEN
    RAISE EXCEPTION 'create_full_refund: order % not found', p_order_id;
  END IF;

  IF p_reason NOT IN ('late_payment','cap_exceeded','campaign_failed',
                      'customer_cancel','admin_cancel','return','goodwill',
                      'tier_credit_overflow') THEN
    RAISE EXCEPTION 'create_full_refund: invalid reason %', p_reason;
  END IF;

  UPDATE public.orders
  SET status = 'refund_pending', updated_at = now()
  WHERE id = p_order_id;

  INSERT INTO public.refunds (order_id, payment_id, amount_piastres, reason)
  VALUES (p_order_id, v_order.payment_id, v_order.total_piastres, p_reason)
  RETURNING id INTO v_refund_id;

  -- Wallet credit portion of the order returns as credit; the rest
  -- goes back to the payment method via the refund row (processed
  -- by the retry job).
  IF v_order.wallet_credit_piastres > 0 THEN
    PERFORM public.wallet_credit(
      v_order.profile_id,
      v_order.wallet_credit_piastres,
      'refund',
      v_refund_id,
      'إرجاع رصيد المحفظة',
      'Wallet credit returned'
    );
  END IF;

  RETURN v_refund_id;
END;
$$;

-- Customer cancel: allowed only while the campaign is still open
-- (before funded). Does NOT release the coupon slot.
CREATE OR REPLACE FUNCTION public.cancel_order_by_customer(
  p_order_id uuid
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_order record;
  v_campaign record;
  v_qty int;
  v_refund uuid;
BEGIN
  SELECT * INTO v_order
  FROM public.orders
  WHERE id = p_order_id
  FOR UPDATE;

  IF v_order.id IS NULL THEN
    RAISE EXCEPTION 'cancel_order_by_customer: order not found';
  END IF;

  -- Ownership: the caller must be the order's owner.
  IF v_order.profile_id <> auth.uid() THEN
    RAISE EXCEPTION 'cancel_order_by_customer: not your order'
      USING ERRCODE = '42501';
  END IF;

  -- Only paid orders can be cancelled.
  IF v_order.status <> 'paid' THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'order_not_paid');
  END IF;

  -- Lock the campaign.
  SELECT * INTO v_campaign
  FROM public.campaigns
  WHERE id = v_order.campaign_id
  FOR UPDATE;

  -- Cancellation is allowed only while the campaign is open.
  IF v_campaign.status <> 'open' THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'campaign_not_open');
  END IF;

  SELECT coalesce(sum(quantity), 0) INTO v_qty
  FROM public.order_items
  WHERE order_id = p_order_id;

  v_refund := public.create_full_refund(p_order_id, 'customer_cancel');

  -- Return the campaign's unit count (single lock, same transaction).
  UPDATE public.campaigns
  SET paid_units = greatest(0, paid_units - v_qty),
      updated_at = now()
  WHERE id = v_campaign.id;

  -- Coupon slot intentionally STAYS reserved while the campaign is
  -- live (see FR-08-1-A).

  INSERT INTO public.campaign_events (campaign_id, event_type, payload)
  VALUES (v_campaign.id, 'order_cancelled',
          jsonb_build_object('order_id', p_order_id, 'units', v_qty));

  RETURN jsonb_build_object('ok', true, 'refund_id', v_refund, 'units_returned', v_qty);
END;
$$;

GRANT EXECUTE ON FUNCTION public.create_full_refund(uuid, text) TO service_role;
GRANT EXECUTE ON FUNCTION public.cancel_order_by_customer(uuid) TO authenticated, service_role;
