-- 015: reviews (verified buyers only) and helpful votes
CREATE TABLE public.reviews (
  id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
  campaign_id uuid NOT NULL REFERENCES public.campaigns(id) ON DELETE CASCADE,
  order_id uuid NOT NULL REFERENCES public.orders(id),
  profile_id uuid NOT NULL REFERENCES public.profiles(id),
  rating int NOT NULL CHECK (rating BETWEEN 1 AND 5),
  body_ar text,
  body_en text,
  photos jsonb NOT NULL DEFAULT '[]',
  status text NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending','approved','rejected')),
  moderation_note text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_reviews_campaign ON public.reviews(campaign_id);
CREATE INDEX idx_reviews_profile ON public.reviews(profile_id);
CREATE INDEX idx_reviews_status ON public.reviews(status);
-- One review per order.
CREATE UNIQUE INDEX idx_reviews_order ON public.reviews(order_id);

CREATE TABLE public.review_votes (
  id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
  review_id uuid NOT NULL REFERENCES public.reviews(id) ON DELETE CASCADE,
  profile_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  is_helpful boolean NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (review_id, profile_id)
);

CREATE INDEX idx_review_votes_review ON public.review_votes(review_id);

-- ─── RLS ────────────────────────────────────────────────────────────────────
ALTER TABLE public.reviews ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.review_votes ENABLE ROW LEVEL SECURITY;

-- Only approved reviews are public.
CREATE POLICY reviews_read ON public.reviews
  FOR SELECT TO authenticated, anon
  USING (status = 'approved' OR public.is_staff());

-- A verified buyer (delivered order) can submit a review for that
-- campaign; it enters the moderation queue as pending.
CREATE POLICY reviews_insert_verified_buyer ON public.reviews
  FOR INSERT TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.orders o
      WHERE o.id = order_id
        AND o.profile_id = auth.uid()
        AND o.status = 'delivered'
        AND o.campaign_id = reviews.campaign_id
    )
  );

-- The author can edit their own pending review.
CREATE POLICY reviews_update_own ON public.reviews
  FOR UPDATE TO authenticated
  USING (profile_id = auth.uid() AND status = 'pending')
  WITH CHECK (profile_id = auth.uid() AND status = 'pending');

CREATE POLICY review_votes_insert ON public.review_votes
  FOR INSERT TO authenticated
  WITH CHECK (profile_id = auth.uid());

CREATE POLICY review_votes_read ON public.review_votes
  FOR SELECT TO authenticated, anon
  USING (true);

SELECT public.attach_updated_at('public.reviews');
