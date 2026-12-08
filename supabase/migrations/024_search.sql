-- 024: search query analytics
CREATE TABLE public.search_queries (
  id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
  query text NOT NULL,
  locale text NOT NULL DEFAULT 'ar',
  profile_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  results_count int NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_search_queries_query ON public.search_queries USING gin (query gin_trgm_ops);
CREATE INDEX idx_search_queries_created ON public.search_queries(created_at);

-- ─── RLS ────────────────────────────────────────────────────────────────────
ALTER TABLE public.search_queries ENABLE ROW LEVEL SECURITY;

-- Inserts are service-role only (search API logs server-side).
-- Staff read for trending analysis.
CREATE POLICY search_queries_staff_read ON public.search_queries
  FOR SELECT TO authenticated
  USING (public.is_staff());
