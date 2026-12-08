-- 019: notifications, preferences, and delivery log
CREATE TABLE public.notifications (
  id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
  profile_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  type text NOT NULL,                     -- order_paid, campaign_funded, ...
  title_ar text NOT NULL,
  title_en text NOT NULL,
  body_ar text NOT NULL DEFAULT '',
  body_en text NOT NULL DEFAULT '',
  data jsonb NOT NULL DEFAULT '{}',
  read_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_notifications_profile ON public.notifications(profile_id);
CREATE INDEX idx_notifications_unread ON public.notifications(profile_id)
  WHERE read_at IS NULL;

CREATE TABLE public.notification_preferences (
  profile_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  type text NOT NULL,
  email boolean NOT NULL DEFAULT true,
  in_app boolean NOT NULL DEFAULT true,
  PRIMARY KEY (profile_id, type)
);

CREATE TABLE public.notifications_log (
  id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
  profile_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  channel text NOT NULL CHECK (channel IN ('email','in_app','whatsapp')),
  type text NOT NULL,
  status text NOT NULL CHECK (status IN ('sent','failed','skipped')),
  payload jsonb NOT NULL DEFAULT '{}',
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_notifications_log_profile ON public.notifications_log(profile_id);

-- ─── RLS ────────────────────────────────────────────────────────────────────
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notification_preferences ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notifications_log ENABLE ROW LEVEL SECURITY;

CREATE POLICY notifications_owner_all ON public.notifications
  FOR ALL TO authenticated
  USING (profile_id = auth.uid())
  WITH CHECK (profile_id = auth.uid());

CREATE POLICY notification_preferences_owner_all ON public.notification_preferences
  FOR ALL TO authenticated
  USING (profile_id = auth.uid())
  WITH CHECK (profile_id = auth.uid());

-- The log is staff-visible only (delivery audit).
CREATE POLICY notifications_log_staff_read ON public.notifications_log
  FOR SELECT TO authenticated
  USING (public.is_staff());
