-- 001: extensions and shared helpers
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS pg_trgm;
CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- updated_at trigger helper
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

-- Attaches the updated_at trigger to a table (idempotent).
CREATE OR REPLACE FUNCTION public.attach_updated_at(p_table text)
RETURNS void
LANGUAGE plpgsql
AS $$
DECLARE
  v_trigger text := 'trg_' || replace(p_table, '.', '_') || '_updated_at';
BEGIN
  EXECUTE format(
    'DROP TRIGGER IF EXISTS %1$I ON %2$s;
     CREATE TRIGGER %1$I
       BEFORE UPDATE ON %2$s
       FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();',
    v_trigger, p_table
  );
END;
$$;
