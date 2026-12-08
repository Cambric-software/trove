-- 031: Harden function permissions.
-- Step 1: Revoke EXECUTE from PUBLIC, anon, and authenticated for every
--         function in the public schema.
-- Step 2: Grant back selectively.
-- Step 3: Guard apply_coupon against caller impersonation.
-- Step 4: Verify cancel_order_by_customer ownership check (exists in 029).

-- ─── Revoke from PUBLIC ──────────────────────────────────────────────────────
REVOKE EXECUTE ON FUNCTION public.set_updated_at()                                             FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.attach_updated_at(text)                                      FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.handle_new_user()                                            FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.products_search_vector()                                     FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.campaigns_search_vector()                                    FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.normalize_arabic(text)                                       FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.is_staff()                                                   FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.has_permission(text)                                         FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.wallet_apply_balance()                                       FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.wallet_spend(uuid, bigint, text, uuid, text, text)           FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.wallet_credit(uuid, bigint, text, uuid, text, text)          FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.best_tier_price(uuid, int)                                   FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.settle_campaign_tiers(uuid)                                  FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.mark_payment_paid(uuid, text, jsonb)                         FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.close_expired_campaigns()                                    FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.create_full_refund(uuid, text)                               FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.cancel_order_by_customer(uuid)                               FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.apply_coupon(text, uuid, bigint, uuid[])                     FROM PUBLIC;

-- ─── Revoke from anon ────────────────────────────────────────────────────────
REVOKE EXECUTE ON FUNCTION public.set_updated_at()                                             FROM anon;
REVOKE EXECUTE ON FUNCTION public.attach_updated_at(text)                                      FROM anon;
REVOKE EXECUTE ON FUNCTION public.handle_new_user()                                            FROM anon;
REVOKE EXECUTE ON FUNCTION public.products_search_vector()                                     FROM anon;
REVOKE EXECUTE ON FUNCTION public.campaigns_search_vector()                                    FROM anon;
REVOKE EXECUTE ON FUNCTION public.normalize_arabic(text)                                       FROM anon;
REVOKE EXECUTE ON FUNCTION public.is_staff()                                                   FROM anon;
REVOKE EXECUTE ON FUNCTION public.has_permission(text)                                         FROM anon;
REVOKE EXECUTE ON FUNCTION public.wallet_apply_balance()                                       FROM anon;
REVOKE EXECUTE ON FUNCTION public.wallet_spend(uuid, bigint, text, uuid, text, text)           FROM anon;
REVOKE EXECUTE ON FUNCTION public.wallet_credit(uuid, bigint, text, uuid, text, text)          FROM anon;
REVOKE EXECUTE ON FUNCTION public.best_tier_price(uuid, int)                                   FROM anon;
REVOKE EXECUTE ON FUNCTION public.settle_campaign_tiers(uuid)                                  FROM anon;
REVOKE EXECUTE ON FUNCTION public.mark_payment_paid(uuid, text, jsonb)                         FROM anon;
REVOKE EXECUTE ON FUNCTION public.close_expired_campaigns()                                    FROM anon;
REVOKE EXECUTE ON FUNCTION public.create_full_refund(uuid, text)                               FROM anon;
REVOKE EXECUTE ON FUNCTION public.cancel_order_by_customer(uuid)                               FROM anon;
REVOKE EXECUTE ON FUNCTION public.apply_coupon(text, uuid, bigint, uuid[])                     FROM anon;

-- ─── Revoke from authenticated ───────────────────────────────────────────────
REVOKE EXECUTE ON FUNCTION public.set_updated_at()                                             FROM authenticated;
REVOKE EXECUTE ON FUNCTION public.attach_updated_at(text)                                      FROM authenticated;
REVOKE EXECUTE ON FUNCTION public.handle_new_user()                                            FROM authenticated;
REVOKE EXECUTE ON FUNCTION public.products_search_vector()                                     FROM authenticated;
REVOKE EXECUTE ON FUNCTION public.campaigns_search_vector()                                    FROM authenticated;
REVOKE EXECUTE ON FUNCTION public.normalize_arabic(text)                                       FROM authenticated;
REVOKE EXECUTE ON FUNCTION public.is_staff()                                                   FROM authenticated;
REVOKE EXECUTE ON FUNCTION public.has_permission(text)                                         FROM authenticated;
REVOKE EXECUTE ON FUNCTION public.wallet_apply_balance()                                       FROM authenticated;
REVOKE EXECUTE ON FUNCTION public.wallet_spend(uuid, bigint, text, uuid, text, text)           FROM authenticated;
REVOKE EXECUTE ON FUNCTION public.wallet_credit(uuid, bigint, text, uuid, text, text)          FROM authenticated;
REVOKE EXECUTE ON FUNCTION public.best_tier_price(uuid, int)                                   FROM authenticated;
REVOKE EXECUTE ON FUNCTION public.settle_campaign_tiers(uuid)                                  FROM authenticated;
REVOKE EXECUTE ON FUNCTION public.mark_payment_paid(uuid, text, jsonb)                         FROM authenticated;
REVOKE EXECUTE ON FUNCTION public.close_expired_campaigns()                                    FROM authenticated;
REVOKE EXECUTE ON FUNCTION public.create_full_refund(uuid, text)                               FROM authenticated;
REVOKE EXECUTE ON FUNCTION public.cancel_order_by_customer(uuid)                               FROM authenticated;
REVOKE EXECUTE ON FUNCTION public.apply_coupon(text, uuid, bigint, uuid[])                     FROM authenticated;

-- ─── Grant back to service_role (everything) ────────────────────────────────
GRANT EXECUTE ON FUNCTION public.set_updated_at()                                              TO service_role;
GRANT EXECUTE ON FUNCTION public.attach_updated_at(text)                                       TO service_role;
GRANT EXECUTE ON FUNCTION public.handle_new_user()                                             TO service_role;
GRANT EXECUTE ON FUNCTION public.products_search_vector()                                      TO service_role;
GRANT EXECUTE ON FUNCTION public.campaigns_search_vector()                                     TO service_role;
GRANT EXECUTE ON FUNCTION public.normalize_arabic(text)                                        TO service_role;
GRANT EXECUTE ON FUNCTION public.is_staff()                                                    TO service_role;
GRANT EXECUTE ON FUNCTION public.has_permission(text)                                          TO service_role;
GRANT EXECUTE ON FUNCTION public.wallet_apply_balance()                                        TO service_role;
GRANT EXECUTE ON FUNCTION public.wallet_spend(uuid, bigint, text, uuid, text, text)            TO service_role;
GRANT EXECUTE ON FUNCTION public.wallet_credit(uuid, bigint, text, uuid, text, text)           TO service_role;
GRANT EXECUTE ON FUNCTION public.best_tier_price(uuid, int)                                    TO service_role;
GRANT EXECUTE ON FUNCTION public.settle_campaign_tiers(uuid)                                   TO service_role;
GRANT EXECUTE ON FUNCTION public.mark_payment_paid(uuid, text, jsonb)                          TO service_role;
GRANT EXECUTE ON FUNCTION public.close_expired_campaigns()                                     TO service_role;
GRANT EXECUTE ON FUNCTION public.create_full_refund(uuid, text)                                TO service_role;
GRANT EXECUTE ON FUNCTION public.cancel_order_by_customer(uuid)                                TO service_role;
GRANT EXECUTE ON FUNCTION public.apply_coupon(text, uuid, bigint, uuid[])                      TO service_role;

-- ─── Grant back to authenticated (selective) ────────────────────────────────
-- Functions called directly by authenticated users:
GRANT EXECUTE ON FUNCTION public.cancel_order_by_customer(uuid)                                TO authenticated;
GRANT EXECUTE ON FUNCTION public.apply_coupon(text, uuid, bigint, uuid[])                      TO authenticated;

-- Functions called indirectly by RLS policies which run as the
-- invoking (authenticated) user — they must be reachable:
GRANT EXECUTE ON FUNCTION public.is_staff()                                                    TO authenticated;
GRANT EXECUTE ON FUNCTION public.has_permission(text)                                          TO authenticated;
GRANT EXECUTE ON FUNCTION public.normalize_arabic(text)                                        TO authenticated;
GRANT EXECUTE ON FUNCTION public.best_tier_price(uuid, int)                                    TO authenticated;

-- ─── apply_coupon: add caller-identity guard ─────────────────────────────────
-- Re-create apply_coupon with an ownership check at the top of the
-- function body. When auth.uid() IS NOT NULL (i.e. the caller is an
-- authenticated user, not the service role), p_profile_id must equal
-- auth.uid() to prevent one user from probing another user's limits.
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
  -- Ownership guard: authenticated callers may only check their own
  -- profile. Service-role callers (auth.uid() IS NULL) are exempt.
  IF auth.uid() IS NOT NULL AND p_profile_id <> auth.uid() THEN
    RAISE EXCEPTION 'apply_coupon: caller may not probe another profile'
      USING ERRCODE = '42501';
  END IF;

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

-- Re-grant after CREATE OR REPLACE reset the ACL.
REVOKE EXECUTE ON FUNCTION public.apply_coupon(text, uuid, bigint, uuid[]) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.apply_coupon(text, uuid, bigint, uuid[]) TO service_role;
GRANT EXECUTE ON FUNCTION public.apply_coupon(text, uuid, bigint, uuid[]) TO authenticated;
