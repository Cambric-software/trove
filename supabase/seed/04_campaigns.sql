-- Seed: 8 campaigns in different states, coupons, reviews,
-- sample orders.
-- Auth users and profiles are created in 01_settings.sql.
-- All UUIDs fixed for repeatability.

-- ─── Campaigns (8 states) ────────────────────────────────────────────────────
INSERT INTO public.campaigns
  (id, product_id, slug, status,
   unit_price_piastres, shipping_fee_piastres,
   min_units, max_units, start_at, deadline, paid_units)
VALUES
  -- 1. draft
  ('40000000-0000-4000-8000-000000000001',
   '30000000-0000-4000-8000-000000000001',
   'premium-cotton-tees', 'draft',
   24900, 3500, 10, 100,
   now() + interval '7 days', now() + interval '21 days', 0),

  -- 2. scheduled (future open)
  ('40000000-0000-4000-8000-000000000002',
   '30000000-0000-4000-8000-000000000002',
   'oversized-hoodie-fw25', 'scheduled',
   49900, 3500, 15, 150,
   now() + interval '1 days', now() + interval '15 days', 0),

  -- 3. open — 6 units paid (below min 10)
  ('40000000-0000-4000-8000-000000000003',
   '30000000-0000-4000-8000-000000000003',
   'summer-linen-pants-2025', 'open',
   37900, 3500, 10, 80,
   now() - interval '3 days', now() + interval '11 days', 6),

  -- 4. funded — 12 units paid, min 10, deadline +5d
  ('40000000-0000-4000-8000-000000000004',
   '30000000-0000-4000-8000-000000000007',
   'fast-charge-powerbank-q3', 'funded',
   59900, 3500, 10, 50,
   now() - interval '5 days', now() + interval '5 days', 12),

  -- 5. closed (deadline passed, funded)
  ('40000000-0000-4000-8000-000000000005',
   '30000000-0000-4000-8000-000000000008',
   'wireless-earbuds-v2', 'closed',
   89900, 3500, 10, NULL,
   now() - interval '20 days', now() - interval '1 day', 18),

  -- 6. in_production
  ('40000000-0000-4000-8000-000000000006',
   '30000000-0000-4000-8000-000000000010',
   'ceramic-mug-set-spring', 'in_production',
   29900, 3500, 10, NULL,
   now() - interval '30 days', now() - interval '10 days', 22),

  -- 7. failed (deadline passed, only 4 units)
  ('40000000-0000-4000-8000-000000000007',
   '30000000-0000-4000-8000-000000000011',
   'linen-cushion-natural', 'failed',
   19900, 3500, 10, NULL,
   now() - interval '20 days', now() - interval '6 days', 4),

  -- 8. completed
  ('40000000-0000-4000-8000-000000000008',
   '30000000-0000-4000-8000-000000000012',
   'ceramic-candle-snuffer-ltd', 'completed',
   15900, 3500, 10, NULL,
   now() - interval '45 days', now() - interval '25 days', 14)
ON CONFLICT (slug) DO NOTHING;

-- Tier pricing on the open campaign (campaign 3)
INSERT INTO public.campaign_price_tiers (campaign_id, min_units, unit_price_piastres) VALUES
  ('40000000-0000-4000-8000-000000000003', 20, 34900),   -- price drops at 20 units
  ('40000000-0000-4000-8000-000000000003', 40, 31900)    -- and again at 40
ON CONFLICT (campaign_id, min_units) DO NOTHING;

-- ─── Sample payments + orders (customers on campaigns 3, 4, 7) ──────────────
-- Payment 1: customer1 on the open campaign
INSERT INTO public.payments (id, profile_id, provider, amount_piastres, status, provider_event_id)
VALUES ('50000000-0000-4000-8000-000000000001',
        '00000001-0000-4000-8000-000000000006', 'mock', 44800, 'paid', 'mock_evt_seed_001')
ON CONFLICT (provider_event_id) DO NOTHING;

INSERT INTO public.orders (id, campaign_id, profile_id, payment_id, status,
  subtotal_piastres, shipping_piastres, total_piastres, expires_at)
VALUES ('60000000-0000-4000-8000-000000000001',
        '40000000-0000-4000-8000-000000000003',
        '00000001-0000-4000-8000-000000000006',
        '50000000-0000-4000-8000-000000000001',
        'paid', 37900, 3500, 41400,
        now() + interval '30 minutes')
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.order_items (order_id, variant_id, quantity, unit_price_piastres, line_total_piastres)
VALUES ('60000000-0000-4000-8000-000000000001',
        '31000000-0000-4000-8000-000000000001', 1, 37900, 37900)
ON CONFLICT DO NOTHING;

-- Payment 2: customer2 on funded campaign
INSERT INTO public.payments (id, profile_id, provider, amount_piastres, status, provider_event_id)
VALUES ('50000000-0000-4000-8000-000000000002',
        '00000001-0000-4000-8000-000000000007', 'mock', 63400, 'paid', 'mock_evt_seed_002')
ON CONFLICT (provider_event_id) DO NOTHING;

INSERT INTO public.orders (id, campaign_id, profile_id, payment_id, status,
  subtotal_piastres, shipping_piastres, total_piastres, expires_at)
VALUES ('60000000-0000-4000-8000-000000000002',
        '40000000-0000-4000-8000-000000000004',
        '00000001-0000-4000-8000-000000000007',
        '50000000-0000-4000-8000-000000000002',
        'paid', 59900, 3500, 63400,
        now() + interval '30 minutes')
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.order_items (order_id, variant_id, quantity, unit_price_piastres, line_total_piastres)
VALUES ('60000000-0000-4000-8000-000000000002',
        '31000000-0000-4000-8000-000000000008', 1, 59900, 59900)
ON CONFLICT DO NOTHING;

-- ─── Coupons ─────────────────────────────────────────────────────────────────
INSERT INTO public.coupons (id, code, type, value, min_order_piastres, max_uses, per_user_limit,
  starts_at, ends_at, is_active) VALUES
  ('70000000-0000-4000-8000-000000000001', 'WELCOME10', 'percentage', 10, 20000, 100, 1,
   now() - interval '1 day', now() + interval '30 days', true),
  ('70000000-0000-4000-8000-000000000002', 'FLAT50', 'fixed', 5000, 50000, 50, 1,
   now() - interval '1 day', now() + interval '7 days', true),
  ('70000000-0000-4000-8000-000000000003', 'EXPIRED', 'percentage', 15, 0, NULL, 10,
   now() - interval '10 days', now() - interval '1 day', true),
  ('70000000-0000-4000-8000-000000000004', 'MAXEDOUT', 'fixed', 1000, 0, 2, 1,
   now() - interval '1 day', now() + interval '30 days', true)
ON CONFLICT (code) DO NOTHING;

-- Pre-consume MAXEDOUT coupon slots
INSERT INTO public.coupon_redemptions (coupon_id, profile_id, order_id, status) VALUES
  ('70000000-0000-4000-8000-000000000004',
   '00000001-0000-4000-8000-000000000006',
   '60000000-0000-4000-8000-000000000001', 'consumed'),
  ('70000000-0000-4000-8000-000000000004',
   '00000001-0000-4000-8000-000000000007',
   '60000000-0000-4000-8000-000000000002', 'consumed')
ON CONFLICT (order_id, coupon_id) DO NOTHING;

-- ─── Reviews (on completed campaign 8) ──────────────────────────────────────
-- Need a delivered order on campaign 8 first.
INSERT INTO public.payments (id, profile_id, provider, amount_piastres, status, provider_event_id)
VALUES ('50000000-0000-4000-8000-000000000003',
        '00000001-0000-4000-8000-000000000006', 'mock', 19400, 'paid', 'mock_evt_seed_003')
ON CONFLICT (provider_event_id) DO NOTHING;

INSERT INTO public.orders (id, campaign_id, profile_id, payment_id, status,
  subtotal_piastres, shipping_piastres, total_piastres, expires_at)
VALUES ('60000000-0000-4000-8000-000000000003',
        '40000000-0000-4000-8000-000000000008',
        '00000001-0000-4000-8000-000000000006',
        '50000000-0000-4000-8000-000000000003',
        'delivered', 15900, 3500, 19400,
        now() - interval '1 day')
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.order_items (order_id, variant_id, quantity, unit_price_piastres, line_total_piastres)
VALUES ('60000000-0000-4000-8000-000000000003',
        '31000000-0000-4000-8000-000000000011', 1, 15900, 15900)
ON CONFLICT DO NOTHING;

INSERT INTO public.reviews (id, campaign_id, order_id, profile_id, rating, body_en, body_ar, status)
VALUES ('80000000-0000-4000-8000-000000000001',
        '40000000-0000-4000-8000-000000000008',
        '60000000-0000-4000-8000-000000000003',
        '00000001-0000-4000-8000-000000000006',
        5, 'Beautiful snuffer, well crafted.', 'طفاية جميلة ومتقنة الصنع.', 'approved')
ON CONFLICT (order_id) DO NOTHING;
