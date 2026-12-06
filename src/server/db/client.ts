import { createClient } from "@supabase/supabase-js";
import { createServerClient } from "@supabase/ssr";
import type { ReadonlyRequestCookies } from "next/dist/server/web/spec-extension/adapters/request-cookies";

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "";
const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY ?? "";

/**
 * Server-side admin client using the service role key.
 * Never expose this to the browser.
 * Returns null in demo mode (service role key not set).
 */
export function createAdminClient() {
  if (!supabaseUrl || !supabaseServiceKey) {
    return null;
  }
  return createClient(supabaseUrl, supabaseServiceKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  });
}

/**
 * Server-side client using the anon key (respects RLS).
 * Requires cookies for session context.
 */
export function createServerSupabaseClient(
  cookieStore: ReadonlyRequestCookies
) {
  if (!supabaseUrl || !supabaseAnonKey) {
    return null;
  }
  return createServerClient(supabaseUrl, supabaseAnonKey, {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll() {
        // Server components cannot set cookies — handled in proxy.ts
      },
    },
  });
}

/**
 * Returns true when Supabase credentials are configured.
 */
export function isSupabaseConfigured(): boolean {
  return Boolean(supabaseUrl && supabaseAnonKey);
}
