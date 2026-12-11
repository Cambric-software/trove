import type { Metadata } from "next";
import { requirePermission, ForbiddenError } from "@/server/services/admin-auth";

export const metadata: Metadata = {
  title: { default: "Admin | Trove", template: "%s | Admin · Trove" },
};

/**
 * Admin layout — fail-closed auth guard.
 *
 * Open access only when NODE_ENV !== 'production' AND DEMO_MODE === 'true'.
 * In all other cases, the user must be authenticated with a staff role.
 *
 * Uses requirePermission() from admin-auth.ts — the same helper every
 * admin page, server action, and admin API route must call.
 */
export default async function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  try {
    // requirePermission() with no argument checks staff membership only.
    // Individual pages call it again with a specific permission key.
    await requirePermission();
  } catch (err) {
    if (err instanceof ForbiddenError) {
      return (
        <html lang="en" dir="ltr">
          <body style={{ fontFamily: "sans-serif", padding: "2rem" }}>
            <h1 style={{ color: "#dc2626" }}>403 — Forbidden</h1>
            <p>{err.message}</p>
            <p>You need a staff account to access the admin panel.</p>
            <a href="/ar" style={{ color: "#d97706" }}>← Back to home</a>
          </body>
        </html>
      );
    }
    // redirect() throws a special Next.js error — re-throw it.
    throw err;
  }

  return (
    <html lang="en" dir="ltr" suppressHydrationWarning>
      <body className="min-h-screen bg-background text-foreground antialiased">
        {children}
      </body>
    </html>
  );
}
