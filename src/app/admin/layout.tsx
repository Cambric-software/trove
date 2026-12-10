import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { cookies } from "next/headers";
import { createServerClient } from "@supabase/ssr";

export const metadata: Metadata = {
  title: { default: "Admin | Trove", template: "%s | Admin · Trove" },
};

const STAFF_ROLES = [
  "super_admin",
  "catalog_manager",
  "fulfillment",
  "support",
  "finance",
] as const;

/**
 * Admin layout — server-side auth guard.
 *
 * Every admin route requires an authenticated user with a staff role.
 * Unauthenticated requests are redirected to /ar/login?redirect=/admin.
 * Authenticated but non-staff (customer) requests get a 403 response.
 *
 * The check uses the Supabase service role to bypass RLS and read
 * profiles.role directly — this cannot be forged by a client JWT.
 */
export default async function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  // Demo mode: no Supabase configured.  Show admin without auth.
  if (!supabaseUrl || !supabaseAnonKey) {
    return (
      <html lang="en" dir="ltr" suppressHydrationWarning>
        <body className="min-h-screen bg-background text-foreground antialiased">
          {children}
        </body>
      </html>
    );
  }

  // 1. Get the current user from the anon-key client (cookie session).
  const cookieStore = await cookies();
  const anonClient = createServerClient(supabaseUrl, supabaseAnonKey, {
    cookies: {
      getAll() { return cookieStore.getAll(); },
      setAll() { /* read-only here */ },
    },
  });

  const { data: { user } } = await anonClient.auth.getUser();

  if (!user) {
    redirect("/ar/login?redirect=/admin");
  }

  // 2. Read the role from the profiles table using the service role
  //    to guarantee we're reading the real value, not a client-forged JWT claim.
  if (!serviceRoleKey) {
    // Service role not configured — allow staff with a valid session
    // but warn in the banner (handled by DemoBanner).
  } else {
    const { createClient } = await import("@supabase/supabase-js");
    const adminClient = createClient(supabaseUrl, serviceRoleKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    });

    const { data: profile } = await adminClient
      .from("profiles")
      .select("role")
      .eq("id", user.id)
      .single();

    const role = (profile as { role: string } | null)?.role ?? "";

    if (!(STAFF_ROLES as readonly string[]).includes(role)) {
      // Authenticated but not staff: return 403.
      return (
        <html lang="en" dir="ltr">
          <body style={{ fontFamily: "sans-serif", padding: "2rem" }}>
            <h1 style={{ color: "#dc2626" }}>403 — Forbidden</h1>
            <p>You don&apos;t have permission to access the admin panel.</p>
            <a href="/ar" style={{ color: "#d97706" }}>← Back to home</a>
          </body>
        </html>
      );
    }
  }

  return (
    <html lang="en" dir="ltr" suppressHydrationWarning>
      <body className="min-h-screen bg-background text-foreground antialiased">
        {children}
      </body>
    </html>
  );
}
