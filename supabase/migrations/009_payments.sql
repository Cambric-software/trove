-- 009: payments (one provider payment, many orders), payment events,
-- refunds, returns. Payments are created BEFORE orders so that
-- orders.payment_id can reference them.
CREATE TABLE public.payments (
  id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
  profile_id uuid NOT NULL REFERENCES public.profiles(id),
  provider text NOT NULL DEFAULT 'mock' CHECK (provider IN ('mock','paymob')),
  provider_payment_id text,
  provider_event_id text UNIQUE,          -- idempotency guard
  amount_piastres bigint NOT NULL CHECK (amount_piastres >= 0),
  currency text NOT NULL DEFAULT 'EGP',
  status text NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending','paid','refunded','failed')),
  payment_method text,
  raw_webhook jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_payments_profile ON public.payments(profile_id);
CREATE INDEX idx_payments_provider_payment ON public.payments(provider_payment_id);
CREATE INDEX idx_payments_status ON public.payments(status);

-- Append-only raw webhook audit log.
CREATE TABLE public.payment_events (
  id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
  provider text NOT NULL,
  provider_event_id text NOT NULL,
  payment_id uuid REFERENCES public.payments(id),
  event_type text NOT NULL,
  raw_payload jsonb NOT NULL,
  received_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (provider_event_id)
);

CREATE INDEX idx_payment_events_payment ON public.payment_events(payment_id);

CREATE TABLE public.refunds (
  id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
  order_id uuid NOT NULL,                -- FK added in 010 (orders table)
  payment_id uuid NOT NULL REFERENCES public.payments(id),
  amount_piastres bigint NOT NULL CHECK (amount_piastres > 0),
  reason text NOT NULL
    CHECK (reason IN ('late_payment','cap_exceeded','campaign_failed',
                      'customer_cancel','admin_cancel','return','goodwill',
                      'tier_credit_overflow')),
  status text NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending','processing','pending_provider_verification',
                      'completed','failed','dead_letter')),
  provider_refund_id text,
  retry_count int NOT NULL DEFAULT 0,
  next_retry_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_refunds_order ON public.refunds(order_id);
CREATE INDEX idx_refunds_status ON public.refunds(status);
CREATE INDEX idx_refunds_retry ON public.refunds(next_retry_at)
  WHERE status IN ('pending','processing','failed');

CREATE TABLE public.returns (
  id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
  order_id uuid NOT NULL,                -- FK added in 010
  reason text NOT NULL CHECK (reason IN ('wrong_item','defective','other')),
  description text NOT NULL,
  photos jsonb NOT NULL DEFAULT '[]',
  status text NOT NULL DEFAULT 'requested'
    CHECK (status IN ('requested','approved','rejected','refunded','replaced','closed')),
  resolution_note text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- ─── RLS ────────────────────────────────────────────────────────────────────
ALTER TABLE public.payments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payment_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.refunds ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.returns ENABLE ROW LEVEL SECURITY;

-- Customers see their own payments; staff see all.
-- Refund and return policies are defined in 010_orders.sql, after the
-- orders table exists (they join on it).
CREATE POLICY payments_owner_read ON public.payments
  FOR SELECT TO authenticated
  USING (profile_id = auth.uid() OR public.is_staff());

CREATE POLICY payment_events_staff_read ON public.payment_events
  FOR SELECT TO authenticated
  USING (
    public.is_staff()
    OR EXISTS (
      SELECT 1 FROM public.payments p
      WHERE p.id = payment_id AND p.profile_id = auth.uid()
    )
  );

-- Payment writes are service-role only (webhooks + cron).

SELECT public.attach_updated_at('public.payments');
SELECT public.attach_updated_at('public.refunds');
SELECT public.attach_updated_at('public.returns');
