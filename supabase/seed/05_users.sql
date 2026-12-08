-- Seed: wallet ledger for customer1 so wallet tests have data.
-- (Auth users and profiles are created in 04_campaigns.sql)
-- This file is intentionally thin; it runs after 04 so profiles exist.

INSERT INTO public.wallet_ledger
  (profile_id, amount_piastres, type, reference_type, description_ar, description_en)
VALUES
  ('00000001-0000-4000-8000-000000000006', 5000, 'credit', 'goodwill',
   'رصيد ترحيبي', 'Welcome credit')
ON CONFLICT DO NOTHING;
