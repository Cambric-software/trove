-- 016: campaign Q&A
CREATE TABLE public.questions (
  id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
  campaign_id uuid NOT NULL REFERENCES public.campaigns(id) ON DELETE CASCADE,
  profile_id uuid NOT NULL REFERENCES public.profiles(id),
  body text NOT NULL,
  is_hidden boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_questions_campaign ON public.questions(campaign_id);

CREATE TABLE public.answers (
  id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
  question_id uuid NOT NULL REFERENCES public.questions(id) ON DELETE CASCADE,
  profile_id uuid NOT NULL REFERENCES public.profiles(id),
  is_admin boolean NOT NULL DEFAULT false,
  body text NOT NULL,
  status text NOT NULL DEFAULT 'approved'
    CHECK (status IN ('pending','approved','rejected')),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_answers_question ON public.answers(question_id);

-- ─── RLS ────────────────────────────────────────────────────────────────────
ALTER TABLE public.questions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.answers ENABLE ROW LEVEL SECURITY;

CREATE POLICY questions_read ON public.questions
  FOR SELECT TO authenticated, anon
  USING (NOT is_hidden OR public.is_staff());

-- Authenticated users can ask on any visible campaign.
CREATE POLICY questions_insert ON public.questions
  FOR INSERT TO authenticated
  WITH CHECK (profile_id = auth.uid());

-- The asker can delete their own question.
CREATE POLICY questions_delete_own ON public.questions
  FOR DELETE TO authenticated
  USING (profile_id = auth.uid());

CREATE POLICY answers_read ON public.answers
  FOR SELECT TO authenticated, anon
  USING (status = 'approved' OR public.is_staff());

-- Verified buyers and staff can answer.
CREATE POLICY answers_insert ON public.answers
  FOR INSERT TO authenticated
  WITH CHECK (
    profile_id = auth.uid()
    AND (
      public.is_staff()
      OR EXISTS (
        SELECT 1 FROM public.orders o
        WHERE o.profile_id = auth.uid() AND o.status = 'delivered'
      )
    )
  );
