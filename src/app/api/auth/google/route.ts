import { NextResponse } from "next/server";
import { createAdminClient } from "@/server/db/client";

/**
 * GET /api/auth/google
 * Redirects to Supabase Google OAuth URL.
 * In demo mode (no Supabase configured) redirects back to login with an error.
 */
export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const locale = searchParams.get("locale") ?? "ar";
  const redirectTo = `${process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000"}/api/auth/callback?locale=${locale}`;

  const db = createAdminClient();
  if (!db) {
    return NextResponse.redirect(
      new URL(`/${locale}/login?error=demo_mode`, request.url),
    );
  }

  const { data, error } = await db.auth.signInWithOAuth({
    provider: "google",
    options: { redirectTo },
  });

  if (error || !data.url) {
    return NextResponse.redirect(
      new URL(`/${locale}/login?error=oauth_failed`, request.url),
    );
  }

  return NextResponse.redirect(data.url);
}
