-- 007: products and variants, with bilingual search vectors
CREATE TABLE public.products (
  id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
  category_id uuid NOT NULL REFERENCES public.categories(id),
  name_ar text NOT NULL,
  name_en text NOT NULL,
  slug text NOT NULL UNIQUE,
  description_ar text NOT NULL DEFAULT '',
  description_en text NOT NULL DEFAULT '',
  images jsonb NOT NULL DEFAULT '[]',     -- [{url, alt}]
  factory_cost_piastres bigint,           -- ADMIN ONLY, never sent to browser
  internal_notes text,                    -- ADMIN ONLY
  is_active boolean NOT NULL DEFAULT true,
  search_vector tsvector,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- Arabic text normalisation: alef variants folded to plain alef,
-- alef maqsura folded to ya, ta marbuta to ha, diacritics and
-- bidi marks stripped, lowercased.
CREATE OR REPLACE FUNCTION public.normalize_arabic(p text)
RETURNS text
LANGUAGE sql
IMMUTABLE
AS $$
  SELECT
    regexp_replace(
      regexp_replace(
        lower(
          translate(
            translate(
              coalesce(p, ''),
              'أإآٱى', 'اااي'
            ),
            'ة', 'ه'
          )
        ),
        '[\u064B-\u065F]', '', 'g'
      ),
      '[\u200c\u200e\u200f]', '', 'g'
    );
$$;

CREATE OR REPLACE FUNCTION public.products_search_vector()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.search_vector :=
    setweight(to_tsvector('simple', public.normalize_arabic(
      coalesce(NEW.name_ar, '') || ' ' || coalesce(NEW.description_ar, ''))), 'A') ||
    setweight(to_tsvector('simple',
      lower(coalesce(NEW.name_en, '')) || ' ' || lower(coalesce(NEW.description_en, ''))), 'B');
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_products_search
  BEFORE INSERT OR UPDATE OF name_ar, name_en, description_ar, description_en
  ON public.products
  FOR EACH ROW EXECUTE FUNCTION public.products_search_vector();

CREATE INDEX idx_products_search ON public.products USING gin (search_vector);
CREATE INDEX idx_products_category ON public.products(category_id);
CREATE INDEX idx_products_name_trgm ON public.products
  USING gin ((coalesce(name_ar,'') || ' ' || coalesce(name_en,'')) gin_trgm_ops);

CREATE TABLE public.product_variants (
  id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
  product_id uuid NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
  attributes jsonb NOT NULL DEFAULT '{}',  -- { "size": "xl", "color": "red" }
  sku text NOT NULL UNIQUE,
  price_override_piastres bigint,           -- null = inherit campaign price
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_product_variants_product ON public.product_variants(product_id);
CREATE INDEX idx_product_variants_attrs ON public.product_variants USING gin (attributes);

-- ─── RLS ────────────────────────────────────────────────────────────────────
ALTER TABLE public.products ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.product_variants ENABLE ROW LEVEL SECURITY;

-- Public reads active products. The admin-only columns
-- (factory_cost_piastres, internal_notes) are stripped by the safe
-- view below; app code serving customers must use that view.
CREATE POLICY products_read ON public.products
  FOR SELECT TO authenticated, anon
  USING (is_active);

CREATE POLICY products_staff_write ON public.products
  FOR ALL TO authenticated
  USING (public.has_permission('catalog.write'))
  WITH CHECK (public.has_permission('catalog.write'));

CREATE POLICY product_variants_read ON public.product_variants
  FOR SELECT TO authenticated, anon
  USING (is_active);

CREATE POLICY product_variants_staff_write ON public.product_variants
  FOR ALL TO authenticated
  USING (public.has_permission('catalog.write'))
  WITH CHECK (public.has_permission('catalog.write'));

-- Public-safe product view: strips admin-only columns.
CREATE OR REPLACE VIEW public.products_public
WITH (security_invoker = true) AS
  SELECT id, category_id, name_ar, name_en, slug,
         description_ar, description_en, images, is_active,
         search_vector, created_at, updated_at
  FROM public.products;

GRANT SELECT ON public.products_public TO authenticated, anon;

SELECT public.attach_updated_at('public.products');
SELECT public.attach_updated_at('public.product_variants');
