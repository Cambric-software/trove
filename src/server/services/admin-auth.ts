/**
 * Admin authentication and permission helpers.
 *
 * Every admin page, server action, and admin API route must call
 * requirePermission() before doing any work.  It throws/redirects on
 * failure — the caller never reaches the guarded code.
 *
 * Fail-closed: when NEXT_PUBLIC_SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY,
 * or Node.js is in production mode, the check is always enforced.
 * Open access is allowed ONLY when both conditions hold:
 *   1. NODE_ENV !== 'production'
 *   2. DEMO_MODE === 'true' (explicit opt-in env var)
 *
 * Usage — in a Server Component or Server Action:
 *   const user = await requirePermission("catalog.write");
 */
import { redirect } from "next/navigation";
import { cookies } from "next/headers";
import { createServerClient } from "@supabase/ssr";
import { createClient } from "@supabase/supabase-js";

const STAFF_ROLES = [
  "super_admin",
  "catalog_manager",
  "fulfillment",
  "support",
  "finance",
] as const;

type StaffRole = (typeof STAFF_ROLES)[number];

export type AdminUser = {
  id: string;
  email: string;
  role: StaffRole;
};

class ForbiddenError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ForbiddenError";
  }
}

/** Returns true when open access is explicitly allowed in development. */
function isDemoModeAllowed(): boolean {
  return (
    process.env.NODE_ENV !== "production" &&
    process.env.DEMO_MODE === "true"
  );
}

/**
 * Returns the authenticated admin user, or:
 * - redirects to /ar/login if not authenticated
 * - throws ForbiddenError if authenticated but not staff
 * - throws ForbiddenError if permission key is missing for the user's role
 *
 * Pass `permission = undefined` to only check that the user is staff.
 */
export async function requirePermission(
  permission?: string,
): Promise<AdminUser> {
  // Demo mode: return a synthetic super_admin without hitting the DB.
  if (isDemoModeAllowed()) {
    return {
      id: "demo-user",
      email: "demo@trove.local",
      role: "super_admin",
    };
  }

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  // In production, missing credentials → deny.
  if (!supabaseUrl || !supabaseAnonKey || !serviceRoleKey) {
    throw new ForbiddenError("Supabase credentials not configured");
  }

  // 1. Get the current user from the session cookie.
  const cookieStore = await cookies();
  const anonClient = createServerClient(supabaseUrl, supabaseAnonKey, {
    cookies: {
      getAll() { return cookieStore.getAll(); },
      setAll() { /* read-only */ },
    },
  });

  const { data: { user } } = await anonClient.auth.getUser();
  if (!user) {
    redirect("/ar/login?redirect=/admin");
  }

  // 2. Read role from profiles using service role (bypasses RLS).
  const adminClient = createClient(supabaseUrl, serviceRoleKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  const { data: profile, error } = await adminClient
    .from("profiles")
    .select("role, email, full_name")
    .eq("id", user.id)
    .single();

  if (error || !profile) {
    throw new ForbiddenError("Profile not found");
  }

  const role = (profile as { role: string }).role;

  if (!(STAFF_ROLES as readonly string[]).includes(role)) {
    throw new ForbiddenError(`Role '${role}' is not a staff role`);
  }

  // 3. If a specific permission is required, check the matrix.
  if (permission) {
    const { data: perm } = await adminClient
      .from("role_permissions")
      .select("permission_key")
      .eq("role_key", role)
      .eq("permission_key", permission)
      .maybeSingle();

    if (!perm) {
      throw new ForbiddenError(
        `Role '${role}' does not have permission '${permission}'`,
      );
    }
  }

  return {
    id: user.id,
    email: (profile as { email: string }).email ?? user.email ?? "",
    role: role as StaffRole,
  };
}

export { ForbiddenError };
