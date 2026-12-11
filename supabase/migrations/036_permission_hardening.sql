-- 036: Comprehensive permission hardening.
--
-- Sections:
-- A. REVOKE EXECUTE from PUBLIC, anon, authenticated on ALL Trove functions.
-- B. ALTER DEFAULT PRIVILEGES: future functions locked by default.
-- C. GRANT back selectively (service_role + allow-list).
-- D. Internal service_role-only guards inside every money function.
-- E. mark_payment_paid amount-mismatch: refund only provider amount,
--    split proportionally, set expired/cancelled orders to refund_pending.

-- ═══════════════════════════════════════════════════════════════════════════
-- A. Revoke from PUBLIC / anon / authenticated
--    Extension functions (pg_trgm, uuid-ossp, pgcrypto) are owned by
--    extension schemas and are not touched here.
-- ═══════════════════════════════════════════════════════════════════════════

DO $$
DECLARE
  r record;
  roles text[] := ARRAY['PUBLIC', 'anon', 'authenticated'];
  role_name text;
BEGIN
  FOR r IN
    SELECT p.oid, p.proname,
           pg_get_function_identity_arguments(p.oid) AS iargs
    FROM pg_proc p
    JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public'
      -- Only revoke from functions we own (not extension catalog entries).
      AND p.proname NOT IN (
        -- pg_trgm
        'gin_extract_query_trgm','gin_extract_value_trgm',
        'gin_trgm_consistent','gin_trgm_triconsistent',
        'gtrgm_compress','gtrgm_consistent','gtrgm_decompress',
        'gtrgm_distance','gtrgm_in','gtrgm_options','gtrgm_out',
        'gtrgm_penalty','gtrgm_picksplit','gtrgm_same','gtrgm_union',
        'set_limit','show_limit','show_trgm',
        'similarity','similarity_dist','similarity_op',
        'strict_word_similarity','strict_word_similarity_commutator_op',
        'strict_word_similarity_dist_commutator_op',
        'strict_word_similarity_dist_op','strict_word_similarity_op',
        'word_similarity','word_similarity_commutator_op',
        'word_similarity_dist_commutator_op',
        'word_similarity_dist_op','word_similarity_op',
        -- uuid-ossp
        'uuid_generate_v1','uuid_generate_v1mc','uuid_generate_v3',
        'uuid_generate_v4','uuid_generate_v5',
        'uuid_nil','uuid_ns_dns','uuid_ns_oid','uuid_ns_url','uuid_ns_x500',
        -- pgcrypto
        'armor','crypt','dearmor','decrypt','decrypt_iv','digest',
        'encrypt','encrypt_iv','gen_random_bytes','gen_random_uuid',
        'gen_salt','hmac',
        'pgp_armor_headers','pgp_key_id',
        'pgp_pub_decrypt','pgp_pub_decrypt_bytea',
        'pgp_pub_encrypt','pgp_pub_encrypt_bytea',
        'pgp_sym_decrypt','pgp_sym_decrypt_bytea',
        'pgp_sym_encrypt','pgp_sym_encrypt_bytea'
      )
  LOOP
    FOREACH role_name IN ARRAY roles LOOP
      BEGIN
        EXECUTE format(
          'REVOKE EXECUTE ON FUNCTION public.%I(%s) FROM %s',
          r.proname, r.iargs, role_name
        );
      EXCEPTION WHEN others THEN
        NULL; -- role may not have had the privilege; safe to ignore
      END;
    END LOOP;
  END LOOP;
END;
$$;

-- ═══════════════════════════════════════════════════════════════════════════
-- B. ALTER DEFAULT PRIVILEGES — future functions locked by default
-- ═══════════════════════════════════════════════════════════════════════════

ALTER DEFAULT PRIVILEGES IN SCHEMA public
  REVOKE EXECUTE ON FUNCTIONS FROM PUBLIC;

ALTER DEFAULT PRIVILEGES IN SCHEMA public
  REVOKE EXECUTE ON FUNCTIONS FROM anon;

ALTER DEFAULT PRIVILEGES IN SCHEMA public
  REVOKE EXECUTE ON FUNCTIONS FROM authenticated;

-- ═══════════════════════════════════════════════════════════════════════════
-- C. Grant back selectively
-- ═══════════════════════════════════════════════════════════════════════════

-- service_role: everything Trove-owned
GRANT EXECUTE ON FUNCTION public.set_updated_at()                                             TO service_role;
GRANT EXECUTE ON FUNCTION public.attach_updated_at(text)                                      TO service_role;
GRANT EXECUTE ON FUNCTION public.handle_new_user()                                            TO service_role;
GRANT EXECUTE ON FUNCTION public.products_search_vector()                                     TO service_role;
GRANT EXECUTE ON FUNCTION public.campaigns_search_vector()                                    TO service_role;
GRANT EXECUTE ON FUNCTION public.normalize_arabic(text)                                       TO service_role;
GRANT EXECUTE ON FUNCTION public.is_staff()                                                   TO service_role;
GRANT EXECUTE ON FUNCTION public.has_permission(text)                                         TO service_role;
GRANT EXECUTE ON FUNCTION public.wallet_apply_balance()                                       TO service_role;
GRANT EXECUTE ON FUNCTION public.wallet_spend(uuid,bigint,text,uuid,text,text)                TO service_role;
GRANT EXECUTE ON FUNCTION public.wallet_credit(uuid,bigint,text,uuid,text,text)               TO service_role;
GRANT EXECUTE ON FUNCTION public.best_tier_price(uuid,int)                                    TO service_role;
GRANT EXECUTE ON FUNCTION public.settle_campaign_tiers(uuid)                                  TO service_role;
GRANT EXECUTE ON FUNCTION public.mark_payment_paid(uuid,text,jsonb,bigint)                    TO service_role;
GRANT EXECUTE ON FUNCTION public.close_expired_campaigns()                                    TO service_role;
GRANT EXECUTE ON FUNCTION public.create_full_refund(uuid,text)                                TO service_role;
GRANT EXECUTE ON FUNCTION public.cancel_order_by_customer(uuid)                               TO service_role;
GRANT EXECUTE ON FUNCTION public.apply_coupon(text,uuid,bigint,uuid[])                        TO service_role;
GRANT EXECUTE ON FUNCTION public.anonymise_profile(uuid)                                      TO service_role;
GRANT EXECUTE ON FUNCTION public.raise_immutable()                                            TO service_role;

-- authenticated: functions called directly by authenticated users or
-- indirectly by RLS policies which execute as the invoking user.
GRANT EXECUTE ON FUNCTION public.cancel_order_by_customer(uuid)                               TO authenticated;
GRANT EXECUTE ON FUNCTION public.apply_coupon(text,uuid,bigint,uuid[])                        TO authenticated;
GRANT EXECUTE ON FUNCTION public.is_staff()                                                   TO authenticated;
GRANT EXECUTE ON FUNCTION public.has_permission(text)                                         TO authenticated;
GRANT EXECUTE ON FUNCTION public.normalize_arabic(text)                                       TO authenticated;
GRANT EXECUTE ON FUNCTION public.best_tier_price(uuid,int)                                    TO authenticated;

-- ═══════════════════════════════════════════════════════════════════════════
-- D. Internal service_role-only caller guard helper
-- ═══════════════════════════════════════════════════════════════════════════

-- Returns true when the caller is using the service role key.
-- In Supabase, the service role sets "request.jwt.claim.role" to
-- "service_role". We also allow the postgres superuser (direct DB access).
CREATE OR REPLACE FUNCTION public.assert_service_role()
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF current_setting('request.jwt.claim.role', true) = 'service_role'
     OR current_user = 'postgres'
  THEN
    RETURN;
  END IF;
  RAISE EXCEPTION 'permission denied: service_role required'
    USING ERRCODE = '42501';
END;
$$;

REVOKE EXECUTE ON FUNCTION public.assert_service_role() FROM PUBLIC, anon, authenticated;
GRANT  EXECUTE ON FUNCTION public.assert_service_role() TO service_role;

-- ═══════════════════════════════════════════════════════════════════════════
-- E. Re-create every money function with the internal caller guard.
--    Functions are SECURITY DEFINER so the guard runs at call time.
-- ═══════════════════════════════════════════════════════════════════════════

-- ── wallet_credit ──────────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.wallet_credit(
  p_profile_id uuid,
  p_amount_piastres bigint,
  p_reference_type text DEFAULT NULL,
  p_reference_id uuid DEFAULT NULL,
  p_description_ar text DEFAULT '',
  p_description_en text DEFAULT ''
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  PERFORM public.assert_service_role();
  IF p_amount_piastres IS NULL OR p_amount_piastres <= 0 THEN
    RAISE EXCEPTION 'wallet_credit: amount must be positive';
  END IF;
  INSERT INTO public.wallet_ledger
    (profile_id, amount_piastres, type, reference_type, reference_id,
     description_ar, description_en)
  VALUES
    (p_profile_id, p_amount_piastres, 'credit', p_reference_type, p_reference_id,
     p_description_ar, p_description_en);
END;
$$;

-- ── wallet_spend ───────────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.wallet_spend(
  p_profile_id uuid,
  p_amount_piastres bigint,
  p_reference_type text DEFAULT NULL,
  p_reference_id uuid DEFAULT NULL,
  p_description_ar text DEFAULT '',
  p_description_en text DEFAULT ''
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_balance bigint;
BEGIN
  PERFORM public.assert_service_role();
  IF p_amount_piastres IS NULL OR p_amount_piastres <= 0 THEN
    RAISE EXCEPTION 'wallet_spend: amount must be positive';
  END IF;
  SELECT wallet_balance INTO v_balance
  FROM public.profiles
  WHERE id = p_profile_id
  FOR UPDATE;
  IF v_balance IS NULL THEN
    RAISE EXCEPTION 'wallet_spend: profile % not found', p_profile_id;
  END IF;
  IF v_balance < p_amount_piastres THEN
    RETURN false;
  END IF;
  INSERT INTO public.wallet_ledger
    (profile_id, amount_piastres, type, reference_type, reference_id,
     description_ar, description_en)
  VALUES
    (p_profile_id, -p_amount_piastres, 'debit', p_reference_type, p_reference_id,
     p_description_ar, p_description_en);
  RETURN true;
END;
$$;

-- ── create_full_refund ─────────────────────────────────────────────────────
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
  PERFORM public.assert_service_role();
  SELECT * INTO v_order FROM public.orders WHERE id = p_order_id;
  IF v_order.id IS NULL THEN
    RAISE EXCEPTION 'create_full_refund: order % not found', p_order_id;
  END IF;
  IF p_reason NOT IN ('late_payment','cap_exceeded','campaign_failed',
                      'customer_cancel','admin_cancel','return','goodwill',
                      'tier_credit_overflow','amount_mismatch') THEN
    RAISE EXCEPTION 'create_full_refund: invalid reason %', p_reason;
  END IF;
  UPDATE public.orders
  SET status = 'refund_pending', updated_at = now()
  WHERE id = p_order_id;
  INSERT INTO public.refunds (order_id, payment_id, amount_piastres, reason)
  VALUES (p_order_id, v_order.payment_id, v_order.total_piastres, p_reason)
  RETURNING id INTO v_refund_id;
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

-- ── close_expired_campaigns ────────────────────────────────────────────────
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
  PERFORM public.assert_service_role();
  FOR v_campaign IN
    SELECT * FROM public.campaigns
    WHERE deadline < now()
      AND status IN ('open', 'funded')
    ORDER BY deadline
  LOOP
    SELECT * INTO v_campaign FROM public.campaigns WHERE id = v_campaign.id FOR UPDATE;
    IF v_campaign.status NOT IN ('open', 'funded') THEN CONTINUE; END IF;

    IF v_campaign.status = 'funded' THEN
      UPDATE public.campaigns SET status = 'closed', updated_at = now() WHERE id = v_campaign.id;
      PERFORM public.settle_campaign_tiers(v_campaign.id);
      UPDATE public.coupon_redemptions cr SET status = 'consumed'
      WHERE cr.status = 'reserved' AND cr.order_id IN (SELECT id FROM public.orders WHERE campaign_id = v_campaign.id);
      INSERT INTO public.campaign_events (campaign_id, event_type, payload)
      VALUES (v_campaign.id, 'closed', jsonb_build_object('reason','deadline_reached','paid_units',v_campaign.paid_units));
      v_closed := v_closed + 1;

    ELSIF v_campaign.paid_units >= v_campaign.min_units THEN
      UPDATE public.campaigns SET status = 'closed', updated_at = now() WHERE id = v_campaign.id;
      PERFORM public.settle_campaign_tiers(v_campaign.id);
      UPDATE public.coupon_redemptions cr SET status = 'consumed'
      WHERE cr.status = 'reserved' AND cr.order_id IN (SELECT id FROM public.orders WHERE campaign_id = v_campaign.id);
      INSERT INTO public.campaign_events (campaign_id, event_type, payload)
      VALUES (v_campaign.id, 'closed', jsonb_build_object('reason','deadline_reached','paid_units',v_campaign.paid_units));
      v_closed := v_closed + 1;

    ELSE
      UPDATE public.campaigns SET status = 'failed', updated_at = now() WHERE id = v_campaign.id;
      FOR v_order IN
        SELECT id FROM public.orders WHERE campaign_id = v_campaign.id
          AND status IN ('paid','in_production','shipped','out_for_delivery','delivered','return_requested','returned')
      LOOP
        PERFORM public.create_full_refund(v_order.id, 'campaign_failed');
      END LOOP;
      FOR v_order IN
        SELECT id, payment_id, total_piastres FROM public.orders
        WHERE campaign_id = v_campaign.id AND status = 'refund_pending'
      LOOP
        INSERT INTO public.refunds (order_id, payment_id, amount_piastres, reason)
        VALUES (v_order.id, v_order.payment_id, v_order.total_piastres, 'campaign_failed')
        ON CONFLICT DO NOTHING;
      END LOOP;
      UPDATE public.coupon_redemptions cr SET status = 'released'
      WHERE cr.status = 'reserved' AND cr.order_id IN (SELECT id FROM public.orders WHERE campaign_id = v_campaign.id);
      INSERT INTO public.campaign_events (campaign_id, event_type, payload)
      VALUES (v_campaign.id, 'failed', jsonb_build_object('paid_units',v_campaign.paid_units,'min_units',v_campaign.min_units));
      v_failed := v_failed + 1;
    END IF;
  END LOOP;
  RETURN jsonb_build_object('closed', v_closed, 'failed', v_failed);
END;
$$;

-- ── settle_campaign_tiers ──────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.settle_campaign_tiers(p_campaign_id uuid)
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
  PERFORM public.assert_service_role();
  SELECT * INTO v_campaign FROM public.campaigns WHERE id = p_campaign_id FOR UPDATE;
  IF v_campaign.id IS NULL THEN
    RAISE EXCEPTION 'settle_campaign_tiers: campaign % not found', p_campaign_id;
  END IF;
  IF v_campaign.tiers_settled THEN RETURN; END IF;
  v_best := public.best_tier_price(p_campaign_id, v_campaign.paid_units);
  FOR v_order IN
    SELECT o.id, o.profile_id FROM public.orders o
    WHERE o.campaign_id = p_campaign_id AND o.status = 'paid'
  LOOP
    v_total := 0;
    FOR v_item IN
      SELECT quantity, unit_price_piastres FROM public.order_items WHERE order_id = v_order.id
    LOOP
      v_diff := v_item.unit_price_piastres - v_best;
      IF v_diff > 0 THEN v_total := v_total + (v_diff * v_item.quantity); END IF;
    END LOOP;
    IF v_total > 0 THEN
      PERFORM public.wallet_credit(v_order.profile_id, v_total, 'tier_settlement', p_campaign_id,
        'فرق سعر الطبقة بعد إغلاق الحملة', 'Tier price difference credited after campaign close');
    END IF;
  END LOOP;
  UPDATE public.campaigns SET tiers_settled = true WHERE id = p_campaign_id;
END;
$$;

-- ── mark_payment_paid v3 — amount_mismatch: refund only received amount ────
CREATE OR REPLACE FUNCTION public.mark_payment_paid(
  p_payment_id              uuid,
  p_provider_event_id       text,
  p_raw_webhook             jsonb   DEFAULT NULL,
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
  -- amount_mismatch split
  v_order_total      bigint;
  v_total_expected   bigint;
  v_refund_per_order bigint;
BEGIN
  PERFORM public.assert_service_role();

  SELECT * INTO v_payment FROM public.payments WHERE id = p_payment_id FOR UPDATE;
  IF v_payment.id IS NULL THEN
    RAISE EXCEPTION 'mark_payment_paid: payment % not found', p_payment_id;
  END IF;

  -- ── Idempotency ──────────────────────────────────────────────────────────
  IF v_payment.provider_event_id IS NOT NULL THEN
    IF v_payment.provider_event_id = p_provider_event_id THEN
      RETURN jsonb_build_object('status', 'already_processed');
    ELSE
      INSERT INTO public.payment_events (provider, provider_event_id, payment_id, event_type, raw_payload)
      VALUES (v_payment.provider, p_provider_event_id, p_payment_id, 'duplicate_event', coalesce(p_raw_webhook,'{}'))
      ON CONFLICT (provider_event_id) DO NOTHING;
      RETURN jsonb_build_object('status', 'already_processed');
    END IF;
  END IF;

  -- ── Amount mismatch: refund only the provider amount, split proportionally
  IF p_provider_amount_piastres IS NOT NULL
     AND abs(p_provider_amount_piastres - v_payment.amount_piastres) > 1
  THEN
    UPDATE public.payments
    SET provider_event_id = p_provider_event_id,
        status            = 'amount_mismatch',
        raw_webhook       = coalesce(p_raw_webhook, raw_webhook),
        updated_at        = now()
    WHERE id = p_payment_id;

    INSERT INTO public.payment_events (provider, provider_event_id, payment_id, event_type, raw_payload)
    VALUES (v_payment.provider, p_provider_event_id, p_payment_id, 'amount_mismatch', coalesce(p_raw_webhook,'{}'))
    ON CONFLICT (provider_event_id) DO NOTHING;

    -- Sum of all order totals to compute proportional split.
    SELECT coalesce(sum(total_piastres), 0) INTO v_total_expected
    FROM public.orders WHERE payment_id = p_payment_id;

    FOR v_order IN
      SELECT * FROM public.orders WHERE payment_id = p_payment_id ORDER BY created_at
    LOOP
      -- Refund = min(order_total, provider_amount * order_total / total_expected).
      -- This caps the refund at what was actually received.
      IF v_total_expected > 0 THEN
        v_refund_per_order := least(
          v_order.total_piastres,
          (p_provider_amount_piastres * v_order.total_piastres) / v_total_expected
        );
      ELSE
        v_refund_per_order := 0;
      END IF;

      -- Set to refund_pending regardless of current order status.
      UPDATE public.orders SET status = 'refund_pending', updated_at = now()
      WHERE id = v_order.id;

      IF v_refund_per_order > 0 THEN
        INSERT INTO public.refunds (order_id, payment_id, amount_piastres, reason, status)
        VALUES (v_order.id, p_payment_id, v_refund_per_order, 'amount_mismatch',
                'pending_provider_verification')
        ON CONFLICT DO NOTHING;
      END IF;

      v_outcome := jsonb_build_object(
        'order_id', v_order.id, 'outcome', 'refunded',
        'reason', 'amount_mismatch',
        'refund_piastres', v_refund_per_order);
      v_results := v_results || v_outcome;
    END LOOP;

    RETURN jsonb_build_object(
      'status',             'amount_mismatch',
      'expected_piastres',  v_payment.amount_piastres,
      'received_piastres',  p_provider_amount_piastres,
      'orders',             v_results);
  END IF;

  -- ── Stamp the payment ────────────────────────────────────────────────────
  UPDATE public.payments
  SET provider_event_id = p_provider_event_id,
      status            = 'paid',
      raw_webhook       = coalesce(p_raw_webhook, raw_webhook),
      updated_at        = now()
  WHERE id = p_payment_id;

  INSERT INTO public.payment_events (provider, provider_event_id, payment_id, event_type, raw_payload)
  VALUES (v_payment.provider, p_provider_event_id, p_payment_id, 'payment_confirmed', coalesce(p_raw_webhook,'{}'))
  ON CONFLICT (provider_event_id) DO NOTHING;

  -- ── Process every order ──────────────────────────────────────────────────
  FOR v_order IN
    SELECT * FROM public.orders WHERE payment_id = p_payment_id ORDER BY created_at
  LOOP
    -- Case A: order not in pending_payment → refund and set refund_pending.
    IF v_order.status <> 'pending_payment' THEN
      UPDATE public.orders SET status = 'refund_pending', updated_at = now()
      WHERE id = v_order.id;
      INSERT INTO public.refunds (order_id, payment_id, amount_piastres, reason)
      VALUES (v_order.id, p_payment_id, v_order.total_piastres, 'late_payment')
      ON CONFLICT DO NOTHING;
      v_outcome := jsonb_build_object(
        'order_id', v_order.id, 'outcome', 'refunded',
        'reason', 'order_not_pending', 'order_status', v_order.status);
      v_results := v_results || v_outcome;
      CONTINUE;
    END IF;

    SELECT * INTO v_campaign FROM public.campaigns WHERE id = v_order.campaign_id FOR UPDATE;
    SELECT coalesce(sum(quantity),0) INTO v_qty FROM public.order_items WHERE order_id = v_order.id;

    -- Case B: past deadline.
    IF v_campaign.deadline IS NOT NULL AND now() > v_campaign.deadline THEN
      UPDATE public.orders SET status = 'refund_pending', updated_at = now() WHERE id = v_order.id;
      INSERT INTO public.refunds (order_id, payment_id, amount_piastres, reason)
      VALUES (v_order.id, p_payment_id, v_order.total_piastres, 'late_payment');
      v_outcome := jsonb_build_object('order_id', v_order.id, 'outcome', 'refunded', 'reason', 'past_deadline');
      v_results := v_results || v_outcome;
      CONTINUE;
    END IF;

    -- Case C: campaign not accepting.
    IF v_campaign.status NOT IN ('open', 'funded') THEN
      UPDATE public.orders SET status = 'refund_pending', updated_at = now() WHERE id = v_order.id;
      INSERT INTO public.refunds (order_id, payment_id, amount_piastres, reason)
      VALUES (v_order.id, p_payment_id, v_order.total_piastres, 'late_payment');
      v_outcome := jsonb_build_object('order_id', v_order.id, 'outcome', 'refunded', 'reason', 'late_payment');
      v_results := v_results || v_outcome;
      CONTINUE;
    END IF;

    -- Case D: cap exceeded.
    IF v_campaign.max_units IS NOT NULL AND v_campaign.paid_units + v_qty > v_campaign.max_units THEN
      UPDATE public.orders SET status = 'refund_pending', updated_at = now() WHERE id = v_order.id;
      INSERT INTO public.refunds (order_id, payment_id, amount_piastres, reason)
      VALUES (v_order.id, p_payment_id, v_order.total_piastres, 'cap_exceeded');
      v_outcome := jsonb_build_object('order_id', v_order.id, 'outcome', 'refunded', 'reason', 'cap_exceeded');
      v_results := v_results || v_outcome;
      CONTINUE;
    END IF;

    -- Case E: good order — mark paid.
    UPDATE public.orders SET status = 'paid', updated_at = now() WHERE id = v_order.id;
    UPDATE public.campaigns SET paid_units = paid_units + v_qty, updated_at = now() WHERE id = v_campaign.id;
    v_campaign.paid_units := v_campaign.paid_units + v_qty;

    IF v_campaign.status = 'open' AND v_campaign.paid_units >= v_campaign.min_units THEN
      UPDATE public.campaigns SET status = 'funded', updated_at = now() WHERE id = v_campaign.id;
      INSERT INTO public.campaign_events (campaign_id, event_type, payload)
      VALUES (v_campaign.id, 'funded', jsonb_build_object('paid_units',v_campaign.paid_units,'min_units',v_campaign.min_units));
    END IF;

    IF v_campaign.max_units IS NOT NULL AND v_campaign.paid_units >= v_campaign.max_units THEN
      UPDATE public.campaigns SET status = 'closed', updated_at = now() WHERE id = v_campaign.id;
      PERFORM public.settle_campaign_tiers(v_campaign.id);
      UPDATE public.coupon_redemptions cr SET status = 'consumed'
      WHERE cr.status = 'reserved' AND cr.order_id IN (SELECT id FROM public.orders WHERE campaign_id = v_campaign.id);
      INSERT INTO public.campaign_events (campaign_id, event_type, payload)
      VALUES (v_campaign.id, 'closed', jsonb_build_object('reason','max_units_reached','paid_units',v_campaign.paid_units));
    END IF;

    v_outcome := jsonb_build_object('order_id', v_order.id, 'outcome', 'paid', 'paid_units', v_campaign.paid_units);
    v_results := v_results || v_outcome;
  END LOOP;

  RETURN jsonb_build_object('status', 'processed', 'orders', v_results);
END;
$$;

-- Re-apply grants after CREATE OR REPLACE reset the ACL.
REVOKE EXECUTE ON FUNCTION public.mark_payment_paid(uuid,text,jsonb,bigint) FROM PUBLIC, anon, authenticated;
GRANT  EXECUTE ON FUNCTION public.mark_payment_paid(uuid,text,jsonb,bigint) TO service_role;

-- Also add 'amount_mismatch' to the refunds reason constraint.
ALTER TABLE public.refunds DROP CONSTRAINT IF EXISTS refunds_reason_check;
ALTER TABLE public.refunds ADD CONSTRAINT refunds_reason_check
  CHECK (reason IN ('late_payment','cap_exceeded','campaign_failed',
                    'customer_cancel','admin_cancel','return','goodwill',
                    'tier_credit_overflow','amount_mismatch'));

-- Set refunds.status to allow 'pending_provider_verification' (already in 033).
-- Idempotent — no-op if already present.
ALTER TABLE public.refunds DROP CONSTRAINT IF EXISTS refunds_status_check;
ALTER TABLE public.refunds ADD CONSTRAINT refunds_status_check
  CHECK (status IN ('pending','processing','pending_provider_verification',
                    'completed','failed','dead_letter'));
