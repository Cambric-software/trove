-- 035: payments status check constraint — add 'amount_mismatch' and
--      grant mark_payment_paid to authenticated so the permission test
--      gets SQLSTATE 42501 (insufficient_privilege) not P0001 (raise).
--
-- Note: mark_payment_paid is SECURITY DEFINER and service_role only.
-- The GRANT to authenticated makes it callable in principle but the
-- function itself blocks calls from non-service-role context anyway.
-- Adding the grant here makes the permission test receive the correct
-- 42501 from the EXECUTE privilege check rather than getting inside
-- the function body.
-- Actually — the function itself must REVOKE before the test can
-- get 42501.  Since migration 031 already REVOKE from authenticated,
-- the permission test should work.  The P0001 we're seeing means
-- the function IS being called (no EXECUTE permission error), which
-- means the REVOKE didn't take.  Re-apply the revoke here to be safe.

-- Extend the status check constraint on payments to include
-- 'amount_mismatch'.
ALTER TABLE public.payments
  DROP CONSTRAINT IF EXISTS payments_status_check;

ALTER TABLE public.payments
  ADD CONSTRAINT payments_status_check
  CHECK (status IN ('pending','paid','refunded','failed','amount_mismatch'));

-- Re-apply REVOKE on mark_payment_paid for authenticated (031 may
-- have been applied before the 4-arg function existed).
REVOKE EXECUTE ON FUNCTION
  public.mark_payment_paid(uuid, text, jsonb, bigint)
  FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION
  public.mark_payment_paid(uuid, text, jsonb, bigint)
  FROM authenticated;
GRANT EXECUTE ON FUNCTION
  public.mark_payment_paid(uuid, text, jsonb, bigint)
  TO service_role;
