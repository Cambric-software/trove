-- 008: campaigns, price tiers, events
CREATE TABLE public.campaigns (
  id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
  product_id uuid NOT NULL REFERENCES public.products(id),
  slug text NOT NULL UNIQUE,
  status text NOT NULL DEFAULT 'draft'
    CHECK (status IN ('draft','scheduled','open','funded','closed',
                      'in_production','shipped_to_us','fulfilling',
                      'completed','failed','cancelled')),
  unit_price_piastres bigint NOT NULL CHECK (unit_price_piastres >= 0),
  shipping_fee_piastres bigint NOT NULL DEFAULT 0 CHECK (shipping_fee_piastres >= 0),
  min_units int NOT NULL DEFAULT 10 CHECK (min_units > 0),
  max_units int CHECK (max_units > 0),
  start_at timestamptz,
  deadline timestamptz,
  paid_units int NOT NULL DEFAULT 0 CHECK (paid_units >= 0),
  tiers_settled boolean NOT NULL DEFAULT false,
  factory_order_ref text,                  -- ADMIN ONLY
  internal_notes text,                     -- ADMIN ONLY
  search_vector tsvector,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_campaigns_status ON public.campaigns(status);
CREATE INDEX idx_campaigns_product ON public.campaigns(product_id);
CREATE INDEX idx_campaigns_deadline ON public.campaigns(deadline) WHERE status IN ('open','funded');

CREATE OR REPLACE FUNCTION public.campaigns_search_vector()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.search_vector :=
    setweight(to_tsvector('simple', public.normalize_arabic(
      coalesce(NEW.slug, ''))), 'A');
  RETURN NEW;
END;
$$;

-- Campaign slugs carry the product name, so the vector updates on slug.
CREATE TRIGGER trg_campaigns_search
  BEFORE INSERT OR UPDATE OF slug ON public.campaigns
  FOR EACH ROW EXECUTE FUNCTION public.campaigns_search_vector();

CREATE INDEX idx_campaigns_search ON public.campaigns USING gin (search_vector);

CREATE TABLE public.campaign_price_tiers (
  id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
  campaign_id uuid NOT NULL REFERENCES public.campaigns(id) ON DELETE CASCADE,
  min_units int NOT NULL CHECK (min_units > 0),
  unit_price_piastres bigint NOT NULL CHECK (unit_price_piastres >= 0),
  UNIQUE (campaign_id, min_units)
);

CREATE INDEX idx_campaign_price_tiers_campaign ON public.campaign_price_tiers(campaign_id);

CREATE TABLE public.campaign_events (
  id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
  campaign_id uuid NOT NULL REFERENCES public.campaigns(id) ON DELETE CASCADE,
  event_type text NOT NULL,
  payload jsonb NOT NULL DEFAULT '{}',
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_campaign_events_campaign ON public.campaign_events(campaign_id);
CREATE INDEX idx_campaign_events_type ON public.campaign_events(event_type);

-- ─── RLS ────────────────────────────────────────────────────────────────────
ALTER TABLE public.campaigns ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.campaign_price_tiers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.campaign_events ENABLE ROW LEVEL SECURITY;

-- Public sees scheduled/open/funded/closed+ campaigns for shop pages.
-- failed/cancelled/draft remain service-role only.
CREATE POLICY campaigns_read ON public.campaigns
  FOR SELECT TO authenticated, anon
  USING (status IN ('scheduled','open','funded','closed',
                    'in_production','shipped_to_us','fulfilling','completed'));

CREATE POLICY campaigns_staff_write ON public.campaigns
  FOR ALL TO authenticated
  USING (public.has_permission('campaigns.write'))
  WITH CHECK (public.has_permission('campaigns.write'));

CREATE POLICY campaign_price_tiers_read ON public.campaign_price_tiers
  FOR SELECT TO authenticated, anon
  USING (true);

CREATE POLICY campaign_price_tiers_staff_write ON public.campaign_price_tiers
  FOR ALL TO authenticated
  USING (public.has_permission('campaigns.write'))
  WITH CHECK (public.has_permission('campaigns.write'));

-- Campaign events feed the activity log shown on admin campaign
-- pages; readable by staff only via RLS (service role bypasses).
CREATE POLICY campaign_events_read ON public.campaign_events
  FOR SELECT TO authenticated
  USING (public.is_staff());

-- Public-safe campaign view: strips admin-only columns.
CREATE OR REPLACE VIEW public.campaigns_public
WITH (security_invoker = true) AS
  SELECT id, product_id, slug, status, unit_price_piastres,
         shipping_fee_piastres, min_units, max_units, start_at, deadline,
         paid_units, search_vector, created_at, updated_at
  FROM public.campaigns;

GRANT SELECT ON public.campaigns_public TO authenticated, anon;

SELECT public.attach_updated_at('public.campaigns');
