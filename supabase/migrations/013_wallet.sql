-- 013: wallet ledger (append-only) with balance trigger
CREATE TABLE public.wallet_ledger (
  id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
  profile_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  amount_piastres bigint NOT NULL,        -- signed: positive credit, negative debit
  type text NOT NULL CHECK (type IN ('credit','debit')),
  reference_type text,
  reference_id uuid,
  description_ar text NOT NULL DEFAULT '',
  description_en text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (
    (type = 'credit' AND amount_piastres > 0)
    OR (type = 'debit' AND amount_piastres < 0)
  )
);

CREATE INDEX idx_wallet_ledger_profile ON public.wallet_ledger(profile_id);
CREATE INDEX idx_wallet_ledger_created ON public.wallet_ledger(created_at);

-- Keep the denormalised profiles.wallet_balance in sync with every
-- ledger insert. The ledger is never UPDATEd or DELETEd (enforced
-- by RLS below — no update/delete policies at all).
CREATE OR REPLACE FUNCTION public.wallet_apply_balance()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  UPDATE public.profiles
  SET wallet_balance = wallet_balance + NEW.amount_piastres
  WHERE id = NEW.profile_id;
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_wallet_apply_balance
  AFTER INSERT ON public.wallet_ledger
  FOR EACH ROW EXECUTE FUNCTION public.wallet_apply_balance();

-- ─── RLS ────────────────────────────────────────────────────────────────────
ALTER TABLE public.wallet_ledger ENABLE ROW LEVEL SECURITY;

-- Customers read their own ledger; staff read all. No UPDATE/DELETE
-- policies exist on purpose: the ledger is append-only.
CREATE POLICY wallet_ledger_read ON public.wallet_ledger
  FOR SELECT TO authenticated
  USING (profile_id = auth.uid() OR public.is_staff());

-- Inserts happen only through wallet_spend/wallet_credit functions
-- (security definer) or the service role.
