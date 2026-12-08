-- 006: dynamic product attributes
CREATE TABLE public.attribute_definitions (
  id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
  key text NOT NULL UNIQUE,               -- e.g. 'size', 'color', 'material'
  name_ar text NOT NULL,
  name_en text NOT NULL,
  type text NOT NULL DEFAULT 'select'
    CHECK (type IN ('select','swatch','number','text')),
  unit text,                              -- for type=number, e.g. 'GB', 'ml'
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.attribute_options (
  id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
  attribute_id uuid NOT NULL REFERENCES public.attribute_definitions(id) ON DELETE CASCADE,
  value text NOT NULL,                    -- machine value, e.g. 'xl'
  label_ar text NOT NULL,
  label_en text NOT NULL,
  color_hex text,                         -- for swatch type
  sort_order int NOT NULL DEFAULT 0,
  UNIQUE (attribute_id, value)
);

CREATE TABLE public.category_attributes (
  category_id uuid NOT NULL REFERENCES public.categories(id) ON DELETE CASCADE,
  attribute_id uuid NOT NULL REFERENCES public.attribute_definitions(id) ON DELETE CASCADE,
  is_filterable boolean NOT NULL DEFAULT true,
  sort_order int NOT NULL DEFAULT 0,
  PRIMARY KEY (category_id, attribute_id)
);

CREATE INDEX idx_attribute_options_attribute ON public.attribute_options(attribute_id);
CREATE INDEX idx_category_attributes_category ON public.category_attributes(category_id);

-- ─── RLS ────────────────────────────────────────────────────────────────────
ALTER TABLE public.attribute_definitions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.attribute_options ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.category_attributes ENABLE ROW LEVEL SECURITY;

CREATE POLICY attribute_definitions_read ON public.attribute_definitions
  FOR SELECT TO authenticated, anon
  USING (is_active);

CREATE POLICY attribute_definitions_staff_write ON public.attribute_definitions
  FOR ALL TO authenticated
  USING (public.has_permission('catalog.write'))
  WITH CHECK (public.has_permission('catalog.write'));

CREATE POLICY attribute_options_read ON public.attribute_options
  FOR SELECT TO authenticated, anon
  USING (true);

CREATE POLICY attribute_options_staff_write ON public.attribute_options
  FOR ALL TO authenticated
  USING (public.has_permission('catalog.write'))
  WITH CHECK (public.has_permission('catalog.write'));

CREATE POLICY category_attributes_read ON public.category_attributes
  FOR SELECT TO authenticated, anon
  USING (true);

CREATE POLICY category_attributes_staff_write ON public.category_attributes
  FOR ALL TO authenticated
  USING (public.has_permission('catalog.write'))
  WITH CHECK (public.has_permission('catalog.write'));

SELECT public.attach_updated_at('public.attribute_definitions');
