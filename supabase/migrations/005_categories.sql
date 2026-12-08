-- 005: categories (unlimited nesting, bilingual, SEO)
CREATE TABLE public.categories (
  id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
  parent_id uuid REFERENCES public.categories(id) ON DELETE SET NULL,
  name_ar text NOT NULL,
  name_en text NOT NULL,
  slug text NOT NULL UNIQUE,
  icon text,
  image_url text,
  seo_title_ar text,
  seo_title_en text,
  seo_description_ar text,
  seo_description_en text,
  sort_order int NOT NULL DEFAULT 0,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_categories_parent ON public.categories(parent_id);
CREATE INDEX idx_categories_slug_trgm ON public.categories USING gin (slug gin_trgm_ops);
CREATE INDEX idx_categories_name_trgm ON public.categories USING gin ((coalesce(name_ar, '') || ' ' || coalesce(name_en, '')) gin_trgm_ops);

-- ─── RLS ────────────────────────────────────────────────────────────────────
ALTER TABLE public.categories ENABLE ROW LEVEL SECURITY;

-- Active categories are public; inactive only via service role.
CREATE POLICY categories_read ON public.categories
  FOR SELECT
  TO authenticated, anon
  USING (is_active);

-- Staff with catalog permission can write (service role bypasses too).
CREATE POLICY categories_staff_write ON public.categories
  FOR ALL
  TO authenticated
  USING (public.has_permission('catalog.write'))
  WITH CHECK (public.has_permission('catalog.write'));

SELECT public.attach_updated_at('public.categories');
