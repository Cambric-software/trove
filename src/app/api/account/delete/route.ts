import { NextResponse } from "next/server";
import { rateLimit } from "@/lib/rate-limit";
import { createServerClient, type CookieOptions } from "@supabase/ssr";
import { createAdminClient } from "@/server/db/client";
import { cookies } from "next/headers";

/**
 * POST /api/account/delete
 * Anonymises the authenticated user's profile via anonymise_profile().
 * Keeps all financial rows intact (orders, payments, wallet ledger).
 */
export async function POST(request: Request) {
  const limited = await rateLimit(request as Parameters<typeof rateLimit>[0]);
  if (limited) return limited;
  const locale = new URL(request.url).searchParams.get("locale") ?? "ar";

  const cookieStore = await cookies();
  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL ?? "",
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "",
    {
      cookies: {
        getAll() { return cookieStore.getAll(); },
        setAll(cs: { name: string; value: string; options?: CookieOptions }[]) { cs.forEach(({ name, value, options }) => cookieStore.set(name, value, options)); },
      },
    },
  );

  const { data: { user } } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  const admin = createAdminClient();
  if (!admin) {
    return NextResponse.json({ error: "demo_mode" }, { status: 503 });
  }

  // Call the Postgres function that anonymises PII while keeping financial rows.
  const { error } = await admin.rpc("anonymise_profile", { p_profile_id: user.id });

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  // Sign the user out of all sessions.
  await supabase.auth.signOut({ scope: "global" });

  return NextResponse.redirect(new URL(`/${locale}`, request.url));
}
