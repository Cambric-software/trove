-- 033: Account deletion, FK hardening, TRUNCATE immutability.
--
-- Changes:
-- 1. wallet_ledger.profile_id FK changed from ON DELETE CASCADE to
--    ON DELETE SET NULL. Deleting a profile row must NOT wipe financial rows.
--    Account deletion uses anonymise_profile(), not DELETE FROM profiles.
-- 2. BEFORE TRUNCATE triggers on wallet_ledger, payment_events, audit_log.
-- 3. anonymise_profile(uuid) function: wipes PII, keeps all financial rows.

-- ─── 1. Fix wallet_ledger FK ─────────────────────────────────────────────────
ALTER TABLE public.wallet_ledger
  DROP CONSTRAINT IF EXISTS wallet_ledger_profile_id_fkey;

ALTER TABLE public.wallet_ledger
  ADD CONSTRAINT wallet_ledger_profile_id_fkey
  FOREIGN KEY (profile_id)
  REFERENCES public.profiles(id)
  ON DELETE SET NULL;

-- ─── 2. BEFORE TRUNCATE triggers ─────────────────────────────────────────────
-- raise_immutable() was created in 032. We reuse it here.
-- TRUNCATE triggers fire once per table (not per row), so FOR EACH STATEMENT.

CREATE TRIGGER trg_wallet_ledger_no_truncate
  BEFORE TRUNCATE ON public.wallet_ledger
  FOR EACH STATEMENT EXECUTE FUNCTION public.raise_immutable();

CREATE TRIGGER trg_payment_events_no_truncate
  BEFORE TRUNCATE ON public.payment_events
  FOR EACH STATEMENT EXECUTE FUNCTION public.raise_immutable();

CREATE TRIGGER trg_audit_log_no_truncate
  BEFORE TRUNCATE ON public.audit_log
  FOR EACH STATEMENT EXECUTE FUNCTION public.raise_immutable();

-- ─── 3. anonymise_profile ────────────────────────────────────────────────────
-- Anonymises a customer account without touching any financial rows.
-- Steps:
--   a. Expire / cancel any pending or cancellable orders.
--   b. Overwrite PII on profiles.
--   c. Delete addresses (not financial — no audit need).
--   d. Set deleted_at.
--   e. Delete the auth.users row (prevents future login).
-- Financial rows kept: orders, payments, payment_events, refunds,
-- wallet_ledger (profile_id set to NULL by FK ON DELETE SET NULL when
-- auth.users is deleted, but we don't delete auth.users here — we
-- nullify PII instead so the FK stays intact for the wallet ledger).
CREATE OR REPLACE FUNCTION public.anonymise_profile(p_profile_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_profile record;
BEGIN
  SELECT * INTO v_profile
  FROM public.profiles
  WHERE id = p_profile_id;

  IF v_profile.id IS NULL THEN
    RAISE EXCEPTION 'anonymise_profile: profile % not found', p_profile_id;
  END IF;

  IF v_profile.deleted_at IS NOT NULL THEN
    RETURN;  -- already anonymised
  END IF;

  -- Expire pending_payment orders so they cannot be completed later.
  UPDATE public.orders
  SET status = 'expired', updated_at = now()
  WHERE profile_id = p_profile_id
    AND status = 'pending_payment';

  -- Cancel open (unfunded) paid orders and queue refunds.
  -- (funded / in-production orders cannot be cancelled by the customer.)
  UPDATE public.orders o
  SET status = 'refund_pending', updated_at = now()
  FROM public.campaigns c
  WHERE o.profile_id = p_profile_id
    AND o.status = 'paid'
    AND o.campaign_id = c.id
    AND c.status = 'open';

  -- Insert refund rows for the orders just moved to refund_pending.
  INSERT INTO public.refunds (order_id, payment_id, amount_piastres, reason)
  SELECT o.id, o.payment_id, o.total_piastres, 'admin_cancel'
  FROM public.orders o
  WHERE o.profile_id = p_profile_id
    AND o.status = 'refund_pending'
    AND NOT EXISTS (
      SELECT 1 FROM public.refunds r WHERE r.order_id = o.id
    );

  -- Wipe PII on profiles. Keep the row so wallet_ledger rows remain
  -- linked and financial history is auditable.
  UPDATE public.profiles
  SET
    full_name   = '[deleted]',
    email       = '[deleted-' || p_profile_id || ']',
    phone       = NULL,
    referral_code = NULL,
    deleted_at  = now(),
    updated_at  = now()
  WHERE id = p_profile_id;

  -- Remove addresses (non-financial, may contain PII).
  DELETE FROM public.addresses WHERE profile_id = p_profile_id;

END;
$$;

REVOKE EXECUTE ON FUNCTION public.anonymise_profile(uuid) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.anonymise_profile(uuid) FROM anon;
REVOKE EXECUTE ON FUNCTION public.anonymise_profile(uuid) FROM authenticated;
GRANT  EXECUTE ON FUNCTION public.anonymise_profile(uuid) TO service_role;
