-- 011: carts (DB-backed for authenticated users, cookie guest carts
-- are merged on login)
CREATE TABLE public.carts (
  id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
  profile_id uuid REFERENCES public.profiles(id) ON DELETE CASCADE,
  session_token text UNIQUE,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (profile_id IS NOT NULL OR session_token IS NOT NULL)
);

CREATE INDEX idx_carts_profile ON public.carts(profile_id);

CREATE TABLE public.cart_items (
  id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
  cart_id uuid NOT NULL REFERENCES public.carts(id) ON DELETE CASCADE,
  campaign_id uuid NOT NULL REFERENCES public.campaigns(id),
  variant_id uuid NOT NULL REFERENCES public.product_variants(id),
  quantity int NOT NULL CHECK (quantity > 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (cart_id, campaign_id, variant_id)
);

CREATE INDEX idx_cart_items_cart ON public.cart_items(cart_id);

-- ─── RLS ────────────────────────────────────────────────────────────────────
ALTER TABLE public.carts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.cart_items ENABLE ROW LEVEL SECURITY;

CREATE POLICY carts_owner_all ON public.carts
  FOR ALL TO authenticated
  USING (profile_id = auth.uid())
  WITH CHECK (profile_id = auth.uid());

CREATE POLICY cart_items_owner_all ON public.cart_items
  FOR ALL TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.carts c
      WHERE c.id = cart_id AND c.profile_id = auth.uid()
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.carts c
      WHERE c.id = cart_id AND c.profile_id = auth.uid()
    )
  );

SELECT public.attach_updated_at('public.carts');
