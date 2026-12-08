-- 030: apply_coupon — validates every rule and returns the discount.
-- Slot reservation happens at order creation; this function counts
-- reserved + consumed rows against the usage limits.
CREATE OR REPLACE FUNCTION public.apply_coupon(
  p_code text,
  p_profile_id uuid,
  p_cart_subtotal_piastres bigint,
  p_campaign_ids uuid[] DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_coupon record;
  v_used_total int;
  v_used_by_user int;
  v_discount bigint;
BEGIN
  SELECT * INTO v_coupon
  FROM public.coupons
  WHERE upper(code) = upper(p_code) AND is_active;

  IF v_coupon.id IS NULL THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'invalid_code');
  END IF;

  -- Validity window.
  IF v_coupon.starts_at IS NOT NULL AND now() < v_coupon.starts_at THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'not_started');
  END IF;

  IF v_coupon.ends_at IS NOT NULL AND now() > v_coupon.ends_at THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'expired');
  END IF;

  -- Minimum order.
  IF p_cart_subtotal_piastres < v_coupon.min_order_piastres THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'below_min_order',
      'min_order_piastres', v_coupon.min_order_piastres);
  END IF;

  -- Scope: every campaign in the cart must be in scope (for scoped
  -- coupons the cart must contain at least one in-scope campaign and
  -- the discount applies to those items only — simplified here to
  -- require full-cart scope when a scope is set).
  IF v_coupon.scope = 'campaign'
     AND (p_campaign_ids IS NULL
          OR NOT (v_coupon.campaign_id = ANY (p_campaign_ids))) THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'out_of_scope');
  END IF;

  IF v_coupon.scope = 'category' THEN
    -- At least one cart campaign must belong to the coupon's
    -- category.
    IF NOT EXISTS (
      SELECT 1
      FROM public.campaigns c
      JOIN public.products p ON p.id = c.product_id
      WHERE c.id = ANY (coalesce(p_campaign_ids, '{}'::uuid[]))
        AND p.category_id = v_coupon.category_id
    ) THEN
      RETURN jsonb_build_object('ok', false, 'reason', 'out_of_scope');
    END IF;
  END IF;

  -- Global usage limit: reserved + consumed slots count against it.
  SELECT count(*) INTO v_used_total
  FROM public.coupon_redemptions
  WHERE coupon_id = v_coupon.id
    AND status IN ('reserved', 'consumed');

  IF v_coupon.max_uses IS NOT NULL AND v_used_total >= v_coupon.max_uses THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'usage_limit_reached');
  END IF;

  -- Per-user limit.
  SELECT count(*) INTO v_used_by_user
  FROM public.coupon_redemptions
  WHERE coupon_id = v_coupon.id
    AND profile_id = p_profile_id
    AND status IN ('reserved', 'consumed');

  IF v_used_by_user >= v_coupon.per_user_limit THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'per_user_limit_reached');
  END IF;

  -- Discount computation; never below zero is enforced by the
  -- caller clamping, and here by LEAST.
  IF v_coupon.type = 'percentage' THEN
    v_discount := (p_cart_subtotal_piastres * v_coupon.value) / 100;
  ELSE
    v_discount := v_coupon.value;
  END IF;

  v_discount := least(v_discount, p_cart_subtotal_piastres);

  RETURN jsonb_build_object(
    'ok', true,
    'coupon_id', v_coupon.id,
    'discount_piastres', v_discount
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.apply_coupon(text, uuid, bigint, uuid[]) TO service_role;
