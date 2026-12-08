-- 021: site settings, feature flags, email templates
CREATE TABLE public.site_settings (
  key text PRIMARY KEY,
  value jsonb NOT NULL,
  type text NOT NULL DEFAULT 'string'
    CHECK (type IN ('int','string','bool','float','json')),
  description text NOT NULL DEFAULT '',
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.feature_flags (
  key text PRIMARY KEY,
  is_enabled boolean NOT NULL DEFAULT false,
  rollout_percentage int NOT NULL DEFAULT 0 CHECK (rollout_percentage BETWEEN 0 AND 100),
  description text NOT NULL DEFAULT '',
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.email_templates (
  id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
  code text NOT NULL UNIQUE,              -- order_confirmation, campaign_funded, ...
  subject_ar text NOT NULL,
  subject_en text NOT NULL,
  body_html_ar text NOT NULL,
  body_html_en text NOT NULL,
  variables jsonb NOT NULL DEFAULT '[]', -- [{name, description_ar, description_en}]
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- Default settings (Phase 1 service reads these; INSERT as typed JSON).
INSERT INTO public.site_settings (key, value, type, description) VALUES
  ('default_min_units', '10', 'int', 'Minimum units for a campaign to fund'),
  ('default_campaign_duration_days', '14', 'int', 'Default campaign duration in days'),
  ('order_expiry_minutes', '30', 'int', 'Minutes before a pending order expires'),
  ('max_units_per_customer', '5', 'int', 'Max units a customer can buy per campaign'),
  ('default_shipping_fee_piastres', '3500', 'int', 'Default shipping fee (piastres)'),
  ('currency', '"EGP"', 'string', 'Display currency'),
  ('enabled_languages', '["ar","en"]', 'json', 'Active locales'),
  ('enabled_payment_methods', '["card","wallet"]', 'json', 'Fawry is behind a feature flag'),
  ('maintenance_mode', 'false', 'bool', 'Show maintenance page on public routes'),
  ('return_window_days', '14', 'int', 'Days after delivery to report a problem'),
  ('contact_email', '"support@trove.example"', 'string', 'Support email address'),
  ('whatsapp_number', '""', 'string', 'WhatsApp support number'),
  ('social_links', '{"instagram":"", "facebook":"", "tiktok":""}', 'json', 'Social URLs'),
  ('free_shipping_threshold_piastres', 'null', 'json', 'Order total above which shipping is free')
ON CONFLICT (key) DO NOTHING;

INSERT INTO public.feature_flags (key, is_enabled, rollout_percentage, description) VALUES
  ('fawry_payments', false, 0, 'Fawry cash-at-outlet payments'),
  ('referral_program', true, 100, 'Referral credit rewards'),
  ('tier_pricing', true, 100, 'Quantity tier pricing display'),
  ('wishlist', true, 100, 'Wishlist and follow features'),
  ('reviews', true, 100, 'Product reviews'),
  ('qa', true, 100, 'Questions and answers'),
  ('meilisearch', false, 0, 'Use Meilisearch instead of Postgres FTS')
ON CONFLICT (key) DO NOTHING;

-- ─── RLS ────────────────────────────────────────────────────────────────────
ALTER TABLE public.site_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.feature_flags ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.email_templates ENABLE ROW LEVEL SECURITY;

-- Settings and flags are world-readable (non-sensitive, needed by
-- the UI); writes are service-role/staff only via server actions.
CREATE POLICY site_settings_read ON public.site_settings
  FOR SELECT TO authenticated, anon USING (true);

CREATE POLICY feature_flags_read ON public.feature_flags
  FOR SELECT TO authenticated, anon USING (true);

CREATE POLICY email_templates_staff_read ON public.email_templates
  FOR SELECT TO authenticated USING (public.is_staff());

SELECT public.attach_updated_at('public.site_settings');
SELECT public.attach_updated_at('public.feature_flags');
SELECT public.attach_updated_at('public.email_templates');
