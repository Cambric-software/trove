-- 023: audit log — every admin write recorded
CREATE TABLE public.audit_log (
  id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
  actor_profile_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  actor_role text NOT NULL DEFAULT '',
  action text NOT NULL,
  entity_type text NOT NULL,
  entity_id text,
  before jsonb,
  after jsonb,
  ip text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_audit_log_actor ON public.audit_log(actor_profile_id);
CREATE INDEX idx_audit_log_entity ON public.audit_log(entity_type, entity_id);
CREATE INDEX idx_audit_log_created ON public.audit_log(created_at);

-- ─── RLS ────────────────────────────────────────────────────────────────────
ALTER TABLE public.audit_log ENABLE ROW LEVEL SECURITY;

-- Staff with audit permission can read; nobody reads via anon.
-- Writes are service-role only (server-side admin actions).
CREATE POLICY audit_log_staff_read ON public.audit_log
  FOR SELECT TO authenticated
  USING (public.has_permission('audit.read'));
