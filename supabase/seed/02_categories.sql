-- Seed: 3 top categories with attribute sets.
-- Apparel (size, color), Electronics (capacity, color), Home (material, color).

-- ─── Attribute definitions ──────────────────────────────────────────────────
INSERT INTO public.attribute_definitions (id, key, name_ar, name_en, type) VALUES
  ('10000000-0000-4000-8000-000000000001', 'size', 'المقاس', 'Size', 'select'),
  ('10000000-0000-4000-8000-000000000002', 'color', 'اللون', 'Color', 'swatch'),
  ('10000000-0000-4000-8000-000000000003', 'material', 'الخامة', 'Material', 'select'),
  ('10000000-0000-4000-8000-000000000004', 'capacity', 'السعة', 'Capacity', 'number')
ON CONFLICT (key) DO NOTHING;

INSERT INTO public.attribute_options (attribute_id, value, label_ar, label_en, color_hex, sort_order) VALUES
  ('10000000-0000-4000-8000-000000000001', 's', 'صغير', 'S', NULL, 0),
  ('10000000-0000-4000-8000-000000000001', 'm', 'وسط', 'M', NULL, 1),
  ('10000000-0000-4000-8000-000000000001', 'l', 'كبير', 'L', NULL, 2),
  ('10000000-0000-4000-8000-000000000001', 'xl', 'XL', 'XL', NULL, 3),
  ('10000000-0000-4000-8000-000000000002', 'black', 'أسود', 'Black', '#1F2937', 0),
  ('10000000-0000-4000-8000-000000000002', 'white', 'أبيض', 'White', '#F9FAFB', 1),
  ('10000000-0000-4000-8000-000000000002', 'navy', 'كحلي', 'Navy', '#1E3A5F', 2),
  ('10000000-0000-4000-8000-000000000002', 'beige', 'بيج', 'Beige', '#E8DCC8', 3),
  ('10000000-0000-4000-8000-000000000003', 'cotton', 'قطن', 'Cotton', NULL, 0),
  ('10000000-0000-4000-8000-000000000003', 'linen', 'كتان', 'Linen', NULL, 1),
  ('10000000-0000-4000-8000-000000000003', 'ceramic', 'سيراميك', 'Ceramic', NULL, 2),
  ('10000000-0000-4000-8000-000000000004', '10000', '10000 mAh', '10000 mAh', NULL, 0),
  ('10000000-0000-4000-8000-000000000004', '20000', '20000 mAh', '20000 mAh', NULL, 1)
ON CONFLICT (attribute_id, value) DO NOTHING;

-- ─── Categories ─────────────────────────────────────────────────────────────
INSERT INTO public.categories (id, name_ar, name_en, slug, sort_order) VALUES
  ('20000000-0000-4000-8000-000000000001', 'ملابس', 'Apparel', 'apparel', 0),
  ('20000000-0000-4000-8000-000000000002', 'إلكترونيات', 'Electronics', 'electronics', 1),
  ('20000000-0000-4000-8000-000000000003', 'المنزل', 'Home', 'home', 2)
ON CONFLICT (slug) DO NOTHING;

-- Category attribute sets
INSERT INTO public.category_attributes (category_id, attribute_id, is_filterable, sort_order) VALUES
  -- Apparel: size + color
  ('20000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000001', true, 0),
  ('20000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000002', true, 1),
  -- Electronics: capacity + color
  ('20000000-0000-4000-8000-000000000002', '10000000-0000-4000-8000-000000000004', true, 0),
  ('20000000-0000-4000-8000-000000000002', '10000000-0000-4000-8000-000000000002', true, 1),
  -- Home: material + color
  ('20000000-0000-4000-8000-000000000003', '10000000-0000-4000-8000-000000000003', true, 0),
  ('20000000-0000-4000-8000-000000000003', '10000000-0000-4000-8000-000000000002', true, 1)
ON CONFLICT (category_id, attribute_id) DO NOTHING;
