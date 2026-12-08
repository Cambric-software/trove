-- 012: coupons and redemptions.
-- Redemption slot lifecycle: reserved (order created) -> consumed
-- (campaign closed successfully) | released (campaign failed).
-- A single-order cancellation within a live campaign does NOT
-- release the slot.
CREATE TABLE public.coupons (
  id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
  code text NOT NULL UNIQUE,
  type text NOT NULL CHECK (type IN ('percentage','fixed')),
  value int NOT NULL CHECK (value > 0),    -- percent (1-100) or piastres
  min_order_piastres bigint NOT NULL DEFAULT 0,
  max_uses int,                            -- null = unlimited
  per_user_limit int NOT NULL DEFAULT 1,
  starts_at timestamptz,
  ends_at timestamptz,
  scope text NOT NULL DEFAULT 'all' CHECK (scope IN ('all','category','campaign')),
  category_id uuid REFERENCES public.categories(id),
  campaign_id uuid REFERENCES public.campaigns(id),
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (
    (scope = 'all')
    OR (scope = 'category' AND category_id IS NOT NULL)
    OR (scope = 'campaign' AND campaign_id IS NOT NULL)
  )
);

ALTER TABLE public.orders
  ADD CONSTRAINT orders_coupon_fk
  FOREIGN KEY (coupon_id) REFERENCES public.coupons(id);

CREATE TABLE public.coupon_redemptions (
  id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
  coupon_id uuid NOT NULL REFERENCES public.coupons(id) ON DELETE CASCADE,
  profile_id uuid NOT NULL REFERENCES public.profiles(id),
  order_id uuid NOT NULL REFERENCES public.orders(id) ON DELETE CASCADE,
  status text NOT NULL DEFAULT 'reserved'
    CHECK (status IN ('reserved','consumed','released')),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (order_id, coupon_id)
);

CREATE INDEX idx_coupon_redemptions_coupon ON public.coupon_redemptions(coupon_id);
CREATE INDEX idx_coupon_redemptions_profile ON public.coupon_redemptions(profile_id);
CREATE INDEX idx_coupon_redemptions_status ON public.coupon_redemptions(status);

-- ─── RLS ────────────────────────────────────────────────────────────────────
ALTER TABLE public.coupons ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.coupon_redemptions ENABLE ROW LEVEL SECURITY;

-- Coupon existence is checked server-side; the table itself is
-- service-role write only. Customers may read their own redemptions.
CREATE POLICY coupons_staff_read ON public.coupons
  FOR SELECT TO authenticated
  USING (public.is_staff());

CREATE POLICY coupon_redemptions_owner_read ON public.coupon_redemptions
  FOR SELECT TO authenticated
  USING (
    profile_id = auth.uid()
    OR EXISTS (
      SELECT 1 FROM public.orders o
      WHERE o.id = order_id AND o.profile_id = auth.uid()
    )
  );

SELECT public.attach_updated_at('public.coupons');
