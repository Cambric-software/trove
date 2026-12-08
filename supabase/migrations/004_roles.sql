-- 004: roles, permissions, role_permissions
CREATE TABLE public.roles (
  key text PRIMARY KEY
    CHECK (key IN ('super_admin','catalog_manager','fulfillment','support','finance')),
  name_ar text NOT NULL,
  name_en text NOT NULL,
  description text NOT NULL DEFAULT ''
);

CREATE TABLE public.permissions (
  key text PRIMARY KEY,
  description text NOT NULL DEFAULT ''
);

CREATE TABLE public.role_permissions (
  role_key text NOT NULL REFERENCES public.roles(key) ON DELETE CASCADE,
  permission_key text NOT NULL REFERENCES public.permissions(key) ON DELETE CASCADE,
  PRIMARY KEY (role_key, permission_key)
);

-- Permission catalogue
INSERT INTO public.permissions (key, description) VALUES
  ('dashboard.view',        'View admin dashboard'),
  ('catalog.read',          'View products, categories, attributes'),
  ('catalog.write',         'Create/edit products, categories, attributes'),
  ('campaigns.read',        'View campaigns'),
  ('campaigns.write',      'Create/edit/open/cancel campaigns'),
  ('orders.read',           'View orders'),
  ('orders.write',          'Change order status, add tracking, notes'),
  ('orders.refund',        'Issue manual refunds'),
  ('fulfillment.ship',      'Create deliveries, print labels'),
  ('refunds.read',          'View refund queue'),
  ('refunds.write',         'Retry or complete refunds'),
  ('customers.read',        'View customers'),
  ('customers.write',       'Block/unblock, wallet adjustments'),
  ('reviews.moderate',      'Approve/reject reviews and answers'),
  ('tickets.read',          'View support tickets'),
  ('tickets.write',         'Reply and change ticket status'),
  ('content.write',         'Edit CMS pages, homepage, banners'),
  ('settings.read',         'View settings and flags'),
  ('settings.write',        'Change settings, flags, templates, roles'),
  ('audit.read',            'View audit log');

-- Roles must exist before grants reference them.
INSERT INTO public.roles (key, name_ar, name_en, description) VALUES
  ('super_admin', 'مدير عام', 'Super Admin', 'Full access to everything'),
  ('catalog_manager', 'مدير الكتالوج', 'Catalog Manager', 'Products, categories, campaigns, content'),
  ('fulfillment', 'الشحن والتنفيذ', 'Fulfillment', 'Shipping and order execution'),
  ('support', 'الدعم', 'Support', 'Tickets, moderation, customer view'),
  ('finance', 'المالية', 'Finance', 'Refunds and reconciliation');

-- Role grant matrix: super_admin gets everything.
INSERT INTO public.role_permissions (role_key, permission_key)
SELECT 'super_admin', key FROM public.permissions;

INSERT INTO public.role_permissions (role_key, permission_key) VALUES
  ('catalog_manager', 'dashboard.view'),
  ('catalog_manager', 'catalog.read'),
  ('catalog_manager', 'catalog.write'),
  ('catalog_manager', 'campaigns.read'),
  ('catalog_manager', 'campaigns.write'),
  ('catalog_manager', 'content.write'),
  ('fulfillment', 'orders.read'),
  ('fulfillment', 'orders.write'),
  ('fulfillment', 'fulfillment.ship'),
  ('support', 'tickets.read'),
  ('support', 'tickets.write'),
  ('support', 'reviews.moderate'),
  ('support', 'customers.read'),
  ('finance', 'refunds.read'),
  ('finance', 'refunds.write'),
  ('finance', 'orders.read'),
  ('finance', 'orders.refund');

-- ─── RLS ────────────────────────────────────────────────────────────────────
ALTER TABLE public.roles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.permissions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.role_permissions ENABLE ROW LEVEL SECURITY;

-- Public read (needed by admin UI to render the matrix after a
-- server-side permission check; the service role bypasses RLS anyway).
CREATE POLICY roles_read ON public.roles FOR SELECT TO authenticated, anon USING (true);
CREATE POLICY permissions_read ON public.permissions FOR SELECT TO authenticated, anon USING (true);
CREATE POLICY role_permissions_read ON public.role_permissions FOR SELECT TO authenticated, anon USING (true);

-- Staff helper: true when the current user holds any staff role.
CREATE OR REPLACE FUNCTION public.is_staff()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.profiles
    WHERE id = auth.uid()
      AND role IN ('super_admin','catalog_manager','fulfillment','support','finance')
      AND deleted_at IS NULL
      AND NOT is_blocked
  );
$$;

-- Permission helper: true when the current user's role grants the key.
CREATE OR REPLACE FUNCTION public.has_permission(p_key text)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.profiles p
    JOIN public.role_permissions rp ON rp.role_key = p.role
    WHERE p.id = auth.uid()
      AND p.deleted_at IS NULL
      AND NOT p.is_blocked
      AND rp.permission_key = p_key
  );
$$;
