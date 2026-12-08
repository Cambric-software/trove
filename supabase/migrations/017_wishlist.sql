-- 017: wishlist and campaign follows
CREATE TABLE public.wishlists (
  id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
  profile_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  campaign_id uuid NOT NULL REFERENCES public.campaigns(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (profile_id, campaign_id)
);

CREATE INDEX idx_wishlists_profile ON public.wishlists(profile_id);

CREATE TABLE public.follows (
  id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
  profile_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  campaign_id uuid NOT NULL REFERENCES public.campaigns(id) ON DELETE CASCADE,
  notify_on_open boolean NOT NULL DEFAULT true,
  notify_on_almost_funded boolean NOT NULL DEFAULT true,
  notify_on_ending boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (profile_id, campaign_id)
);

CREATE INDEX idx_follows_profile ON public.follows(profile_id);
CREATE INDEX idx_follows_campaign ON public.follows(campaign_id);

-- ─── RLS ────────────────────────────────────────────────────────────────────
ALTER TABLE public.wishlists ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.follows ENABLE ROW LEVEL SECURITY;

CREATE POLICY wishlists_owner_all ON public.wishlists
  FOR ALL TO authenticated
  USING (profile_id = auth.uid())
  WITH CHECK (profile_id = auth.uid());

CREATE POLICY follows_owner_all ON public.follows
  FOR ALL TO authenticated
  USING (profile_id = auth.uid())
  WITH CHECK (profile_id = auth.uid());
