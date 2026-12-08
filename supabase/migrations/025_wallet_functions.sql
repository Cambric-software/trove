-- 025: wallet_spend and wallet_credit (append-only ledger)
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
  -- Amount must be positive; the ledger stores it as a negative debit.
  IF p_amount_piastres IS NULL OR p_amount_piastres <= 0 THEN
    RAISE EXCEPTION 'wallet_spend: amount must be positive';
  END IF;

  -- Lock the profile row so concurrent spends cannot overdraw.
  SELECT wallet_balance INTO v_balance
  FROM public.profiles
  WHERE id = p_profile_id
  FOR UPDATE;

  IF v_balance IS NULL THEN
    RAISE EXCEPTION 'wallet_spend: profile % not found', p_profile_id;
  END IF;

  IF v_balance < p_amount_piastres THEN
    RETURN false;                          -- insufficient funds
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

GRANT EXECUTE ON FUNCTION public.wallet_spend(uuid, bigint, text, uuid, text, text) TO service_role;
GRANT EXECUTE ON FUNCTION public.wallet_credit(uuid, bigint, text, uuid, text, text) TO service_role;
