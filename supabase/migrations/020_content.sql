-- 020: CMS pages, versions, homepage sections, banners
CREATE TABLE public.content_pages (
  id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
  slug text NOT NULL UNIQUE,
  title_ar text NOT NULL,
  title_en text NOT NULL,
  body_ar text NOT NULL DEFAULT '',
  body_en text NOT NULL DEFAULT '',
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','published')),
  seo_title_ar text,
  seo_title_en text,
  seo_description_ar text,
  seo_description_en text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.content_page_versions (
  id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
  page_id uuid NOT NULL REFERENCES public.content_pages(id) ON DELETE CASCADE,
  version int NOT NULL,
  title_ar text NOT NULL,
  title_en text NOT NULL,
  body_ar text NOT NULL,
  body_en text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (page_id, version)
);

CREATE INDEX idx_content_page_versions_page ON public.content_page_versions(page_id);

CREATE TABLE public.homepage_sections (
  id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
  section_type text NOT NULL
    CHECK (section_type IN ('hero_banner','campaign_carousel','category_grid',
                            'ending_soon','almost_funded','trending','new_arrivals',
                            'editorial_banner','trust_strip','faq_teaser')),
  title_ar text,
  title_en text,
  config jsonb NOT NULL DEFAULT '{}',     -- data source, manual picks, ...
  sort_order int NOT NULL DEFAULT 0,
  visible_from timestamptz,
  visible_until timestamptz,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_homepage_sections_order ON public.homepage_sections(sort_order);

CREATE TABLE public.banners (
  id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
  placement text NOT NULL DEFAULT 'top_bar'
    CHECK (placement IN ('top_bar','hero','inline')),
  text_ar text NOT NULL,
  text_en text NOT NULL,
  image_url text,
  link_url text,
  start_at timestamptz NOT NULL DEFAULT now(),
  end_at timestamptz,
  audience_language text CHECK (audience_language IN ('ar','en')),
  is_active boolean NOT NULL DEFAULT true,
  sort_order int NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- ─── RLS ────────────────────────────────────────────────────────────────────
ALTER TABLE public.content_pages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.content_page_versions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.homepage_sections ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.banners ENABLE ROW LEVEL SECURITY;

-- Published pages are public.
CREATE POLICY content_pages_read ON public.content_pages
  FOR SELECT TO authenticated, anon
  USING (status = 'published' OR public.is_staff());

CREATE POLICY content_page_versions_read ON public.content_page_versions
  FOR SELECT TO authenticated, anon
  USING (
    public.is_staff()
    OR EXISTS (
      SELECT 1 FROM public.content_pages p
      WHERE p.id = page_id AND p.status = 'published'
    )
  );

-- Active, scheduled homepage sections and banners are public.
CREATE POLICY homepage_sections_read ON public.homepage_sections
  FOR SELECT TO authenticated, anon
  USING (is_active AND (visible_from IS NULL OR visible_from <= now())
         AND (visible_until IS NULL OR visible_until >= now()));

CREATE POLICY banners_read ON public.banners
  FOR SELECT TO authenticated, anon
  USING (is_active AND start_at <= now() AND (end_at IS NULL OR end_at >= now()));

SELECT public.attach_updated_at('public.content_pages');
SELECT public.attach_updated_at('public.homepage_sections');
SELECT public.attach_updated_at('public.banners');
