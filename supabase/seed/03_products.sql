-- Seed: 12 products with variants across 3 categories.
-- Fixed UUIDs so the seed is repeatable.

-- ─── Apparel (6 products) ───────────────────────────────────────────────────
INSERT INTO public.products (id, category_id, name_ar, name_en, slug, description_ar, description_en, is_active) VALUES
  ('30000000-0000-4000-8000-000000000001', '20000000-0000-4000-8000-000000000001',
   'تيشيرت قطن فاخر', 'Premium Cotton Tee', 'premium-cotton-tee',
   'تيشيرت مصنوع من قطن 100% عالي الجودة', 'Made from 100% premium cotton', true),
  ('30000000-0000-4000-8000-000000000002', '20000000-0000-4000-8000-000000000001',
   'هودي أوفرسايز', 'Oversized Hoodie', 'oversized-hoodie',
   'هودي مريح بقصة واسعة', 'Comfortable oversized fit hoodie', true),
  ('30000000-0000-4000-8000-000000000003', '20000000-0000-4000-8000-000000000001',
   'بنطلون كتان صيفي', 'Summer Linen Pants', 'summer-linen-pants',
   'بنطلون خفيف للصيف من الكتان الطبيعي', 'Lightweight natural linen summer pants', true),
  ('30000000-0000-4000-8000-000000000004', '20000000-0000-4000-8000-000000000001',
   'قميص أوكسفورد', 'Oxford Shirt', 'oxford-shirt',
   'قميص كلاسيكي من قماش الأوكسفورد', 'Classic Oxford weave shirt', true),
  ('30000000-0000-4000-8000-000000000005', '20000000-0000-4000-8000-000000000001',
   'جاكيت دنيم', 'Denim Jacket', 'denim-jacket',
   'جاكيت دنيم عصري', 'Modern denim jacket', true),
  ('30000000-0000-4000-8000-000000000006', '20000000-0000-4000-8000-000000000001',
   'شورت رياضي', 'Athletic Shorts', 'athletic-shorts',
   'شورت رياضي مريح', 'Comfortable athletic shorts', true)
ON CONFLICT (slug) DO NOTHING;

-- ─── Electronics (3 products) ───────────────────────────────────────────────
INSERT INTO public.products (id, category_id, name_ar, name_en, slug, description_ar, description_en, is_active) VALUES
  ('30000000-0000-4000-8000-000000000007', '20000000-0000-4000-8000-000000000002',
   'باور بانك سريع الشحن', 'Fast Charge Power Bank', 'fast-charge-powerbank',
   'باور بانك بشحن 65 واط', '65W fast charging power bank', true),
  ('30000000-0000-4000-8000-000000000008', '20000000-0000-4000-8000-000000000002',
   'سماعة لاسلكية', 'Wireless Earbuds', 'wireless-earbuds',
   'سماعة بلوتوث بإلغاء الضوضاء', 'Noise-cancelling bluetooth earbuds', true),
  ('30000000-0000-4000-8000-000000000009', '20000000-0000-4000-8000-000000000002',
   'شاحن ماغسيف', 'MagSafe Charger', 'magsafe-charger',
   'شاحن لاسلكي متوافق مع ماغسيف', 'MagSafe-compatible wireless charger', true)
ON CONFLICT (slug) DO NOTHING;

-- ─── Home (3 products) ──────────────────────────────────────────────────────
INSERT INTO public.products (id, category_id, name_ar, name_en, slug, description_ar, description_en, is_active) VALUES
  ('30000000-0000-4000-8000-000000000010', '20000000-0000-4000-8000-000000000003',
   'طقم أكواب سيراميك', 'Ceramic Mug Set', 'ceramic-mug-set',
   'طقم أكواب سيراميك مصنوعة يدوياً', 'Handcrafted ceramic mug set', true),
  ('30000000-0000-4000-8000-000000000011', '20000000-0000-4000-8000-000000000003',
   'وسادة كتان', 'Linen Cushion', 'linen-cushion',
   'وسادة ديكور من الكتان الطبيعي', 'Natural linen decorative cushion', true),
  ('30000000-0000-4000-8000-000000000012', '20000000-0000-4000-8000-000000000003',
   'طفاية شمع سيراميك', 'Ceramic Candle Snuffer', 'ceramic-candle-snuffer',
   'طفاية شمع أنيقة من السيراميك', 'Elegant ceramic candle snuffer', true)
ON CONFLICT (slug) DO NOTHING;

-- ─── Variants ───────────────────────────────────────────────────────────────
-- Cotton Tee: 4 sizes × 2 colors = 8 variants (seed 4 key ones)
INSERT INTO public.product_variants (id, product_id, attributes, sku) VALUES
  ('31000000-0000-4000-8000-000000000001', '30000000-0000-4000-8000-000000000001', '{"size":"m","color":"black"}', 'PCT-M-BLK'),
  ('31000000-0000-4000-8000-000000000002', '30000000-0000-4000-8000-000000000001', '{"size":"l","color":"black"}', 'PCT-L-BLK'),
  ('31000000-0000-4000-8000-000000000003', '30000000-0000-4000-8000-000000000001', '{"size":"m","color":"white"}', 'PCT-M-WHT'),
  ('31000000-0000-4000-8000-000000000004', '30000000-0000-4000-8000-000000000001', '{"size":"l","color":"white"}', 'PCT-L-WHT'),
  -- Hoodie
  ('31000000-0000-4000-8000-000000000005', '30000000-0000-4000-8000-000000000002', '{"size":"m","color":"navy"}', 'OHD-M-NVY'),
  ('31000000-0000-4000-8000-000000000006', '30000000-0000-4000-8000-000000000002', '{"size":"l","color":"navy"}', 'OHD-L-NVY'),
  ('31000000-0000-4000-8000-000000000007', '30000000-0000-4000-8000-000000000002', '{"size":"xl","color":"beige"}', 'OHD-XL-BGE'),
  -- Power bank
  ('31000000-0000-4000-8000-000000000008', '30000000-0000-4000-8000-000000000007', '{"capacity":"10000","color":"black"}', 'PBK-10K-BLK'),
  ('31000000-0000-4000-8000-000000000009', '30000000-0000-4000-8000-000000000007', '{"capacity":"20000","color":"black"}', 'PBK-20K-BLK'),
  -- Ceramic mugs
  ('31000000-0000-4000-8000-000000000010', '30000000-0000-4000-8000-000000000010', '{"color":"white"}', 'CMG-WHT'),
  ('31000000-0000-4000-8000-000000000011', '30000000-0000-4000-8000-000000000010', '{"color":"black"}', 'CMG-BLK'),
  -- Linen cushion
  ('31000000-0000-4000-8000-000000000012', '30000000-0000-4000-8000-000000000011', '{"material":"linen","color":"beige"}', 'LCN-LN-BGE')
ON CONFLICT (sku) DO NOTHING;
