-- 014: referrals — both sides credited when the referred customer's
-- first campaign funds
CREATE TABLE public.referrals (
  id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
  referrer_profile_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  referred_profile_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  campaign_id uuid REFERENCES public.campaigns(id),
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','rewarded')),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (referred_profile_id)           -- each customer referred at most once
);

CREATE INDEX idx_referrals_referrer ON public.referrals(referrer_profile_id);

-- ─── RLS ────────────────────────────────────────────────────────────────────
ALTER TABLE public.referrals ENABLE ROW LEVEL SECURITY;

CREATE POLICY referrals_read ON public.referrals
  FOR SELECT TO authenticated
  USING (
    referrer_profile_id = auth.uid()
    OR referred_profile_id = auth.uid()
    OR public.is_staff()
  );

-- Writes are service-role only (landing-page cookie flow).
