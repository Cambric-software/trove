-- 032: Immutability triggers for append-only tables.
-- wallet_ledger, payment_events, and audit_log must never be updated
-- or deleted — not even by the postgres superuser or service_role.
-- The trigger fires BEFORE the DML so it always wins.

CREATE OR REPLACE FUNCTION public.raise_immutable()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  RAISE EXCEPTION '% rows are immutable and cannot be % ',
    TG_TABLE_NAME, TG_OP
    USING ERRCODE = '42000';
END;
$$;

-- ─── wallet_ledger ───────────────────────────────────────────────────────────
DROP TRIGGER IF EXISTS trg_wallet_ledger_no_update ON public.wallet_ledger;
CREATE TRIGGER trg_wallet_ledger_no_update
  BEFORE UPDATE ON public.wallet_ledger
  FOR EACH ROW EXECUTE FUNCTION public.raise_immutable();

DROP TRIGGER IF EXISTS trg_wallet_ledger_no_delete ON public.wallet_ledger;
CREATE TRIGGER trg_wallet_ledger_no_delete
  BEFORE DELETE ON public.wallet_ledger
  FOR EACH ROW EXECUTE FUNCTION public.raise_immutable();

-- ─── payment_events ──────────────────────────────────────────────────────────
DROP TRIGGER IF EXISTS trg_payment_events_no_update ON public.payment_events;
CREATE TRIGGER trg_payment_events_no_update
  BEFORE UPDATE ON public.payment_events
  FOR EACH ROW EXECUTE FUNCTION public.raise_immutable();

DROP TRIGGER IF EXISTS trg_payment_events_no_delete ON public.payment_events;
CREATE TRIGGER trg_payment_events_no_delete
  BEFORE DELETE ON public.payment_events
  FOR EACH ROW EXECUTE FUNCTION public.raise_immutable();

-- ─── audit_log ───────────────────────────────────────────────────────────────
DROP TRIGGER IF EXISTS trg_audit_log_no_update ON public.audit_log;
CREATE TRIGGER trg_audit_log_no_update
  BEFORE UPDATE ON public.audit_log
  FOR EACH ROW EXECUTE FUNCTION public.raise_immutable();

DROP TRIGGER IF EXISTS trg_audit_log_no_delete ON public.audit_log;
CREATE TRIGGER trg_audit_log_no_delete
  BEFORE DELETE ON public.audit_log
  FOR EACH ROW EXECUTE FUNCTION public.raise_immutable();
