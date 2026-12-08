-- 010: orders and order items, plus the refund/return policies that
-- join on orders.
CREATE TABLE public.orders (
  id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
  campaign_id uuid NOT NULL REFERENCES public.campaigns(id),
  profile_id uuid NOT NULL REFERENCES public.profiles(id),
  payment_id uuid NOT NULL REFERENCES public.payments(id),
  status text NOT NULL DEFAULT 'pending_payment'
    CHECK (status IN ('pending_payment','paid','in_production','shipped',
                      'out_for_delivery','delivered','refund_pending',
                      'refunded','payment_failed','expired','cancelled',
                      'return_requested','returned')),
  subtotal_piastres bigint NOT NULL CHECK (subtotal_piastres >= 0),
  shipping_piastres bigint NOT NULL DEFAULT 0 CHECK (shipping_piastres >= 0),
  discount_piastres bigint NOT NULL DEFAULT 0 CHECK (discount_piastres >= 0),
  wallet_credit_piastres bigint NOT NULL DEFAULT 0 CHECK (wallet_credit_piastres >= 0),
  total_piastres bigint NOT NULL CHECK (total_piastres >= 0),
  coupon_id uuid,                          -- FK added in 012
  idempotency_key text UNIQUE,
  address_snapshot jsonb NOT NULL DEFAULT '{}',
  terms_version text,
  terms_accepted_at timestamptz,
  expires_at timestamptz,
  tracking_number text,
  admin_notes text,                        -- ADMIN ONLY
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- One order per payment per campaign (multi-campaign checkout).
CREATE UNIQUE INDEX idx_orders_payment_campaign
  ON public.orders(payment_id, campaign_id);

CREATE INDEX idx_orders_profile ON public.orders(profile_id);
CREATE INDEX idx_orders_campaign ON public.orders(campaign_id);
CREATE INDEX idx_orders_status ON public.orders(status);
CREATE INDEX idx_orders_expires ON public.orders(expires_at)
  WHERE status = 'pending_payment';

CREATE TABLE public.order_items (
  id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
  order_id uuid NOT NULL REFERENCES public.orders(id) ON DELETE CASCADE,
  variant_id uuid NOT NULL REFERENCES public.product_variants(id),
  quantity int NOT NULL CHECK (quantity > 0),
  unit_price_piastres bigint NOT NULL CHECK (unit_price_piastres >= 0),
  line_total_piastres bigint NOT NULL CHECK (line_total_piastres >= 0),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_order_items_order ON public.order_items(order_id);
CREATE INDEX idx_order_items_variant ON public.order_items(variant_id);

-- Now the refund/return policies (orders exists).
-- Add the missing FKs from 009.
ALTER TABLE public.refunds
  ADD CONSTRAINT refunds_order_fk
  FOREIGN KEY (order_id) REFERENCES public.orders(id);

ALTER TABLE public.returns
  ADD CONSTRAINT returns_order_fk
  FOREIGN KEY (order_id) REFERENCES public.orders(id);

-- ─── RLS ────────────────────────────────────────────────────────────────────
ALTER TABLE public.orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.order_items ENABLE ROW LEVEL SECURITY;

CREATE POLICY orders_owner_read ON public.orders
  FOR SELECT TO authenticated
  USING (profile_id = auth.uid() OR public.is_staff());

-- Orders are created via service role (server action); customers
-- may only update for cancellation — handled by a Postgres function
-- run as the customer. All other writes are service-role only.

CREATE POLICY order_items_read ON public.order_items
  FOR SELECT TO authenticated
  USING (
    public.is_staff()
    OR EXISTS (
      SELECT 1 FROM public.orders o
      WHERE o.id = order_id AND o.profile_id = auth.uid()
    )
  );

CREATE POLICY refunds_read ON public.refunds
  FOR SELECT TO authenticated
  USING (
    public.is_staff()
    OR EXISTS (
      SELECT 1 FROM public.orders o
      WHERE o.id = order_id AND o.profile_id = auth.uid()
    )
  );

CREATE POLICY returns_read ON public.returns
  FOR SELECT TO authenticated
  USING (
    public.is_staff()
    OR EXISTS (
      SELECT 1 FROM public.orders o
      WHERE o.id = order_id AND o.profile_id = auth.uid()
    )
  );

-- Customers can file a return request on their own delivered order.
CREATE POLICY returns_insert ON public.returns
  FOR INSERT TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.orders o
      WHERE o.id = order_id
        AND o.profile_id = auth.uid()
        AND o.status = 'delivered'
    )
  );

SELECT public.attach_updated_at('public.orders');
