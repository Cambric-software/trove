import { NextResponse } from "next/server";
import { rateLimit } from "@/lib/rate-limit";
import { createServerClient, type CookieOptions } from "@supabase/ssr";
import { cookies } from "next/headers";

/**
 * GET /api/account/export
 * Returns a JSON export of the authenticated user's data.
 * Phase 9 adds a background job + email delivery for large datasets.
 */
export async function GET(request: Request) {
  const limited = await rateLimit(request as Parameters<typeof rateLimit>[0]);
  if (limited) return limited;
  // locale used in Phase 5 for redirect after export
  const _locale = new URL(request.url).searchParams.get("locale") ?? "ar";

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

  const [profile, addresses, orders, wallet] = await Promise.all([
    supabase.from("profiles").select("id, full_name, email, phone, preferred_locale, referral_code, wallet_balance, created_at").eq("id", user.id).single(),
    supabase.from("addresses").select("*").eq("profile_id", user.id),
    supabase.from("orders").select("id, status, total_piastres, created_at, campaign_id").eq("profile_id", user.id),
    supabase.from("wallet_ledger").select("amount_piastres, type, description_en, created_at").eq("profile_id", user.id),
  ]);

  const exportData = {
    exported_at: new Date().toISOString(),
    profile: profile.data,
    addresses: addresses.data ?? [],
    orders: orders.data ?? [],
    wallet_transactions: wallet.data ?? [],
  };

  return new NextResponse(JSON.stringify(exportData, null, 2), {
    status: 200,
    headers: {
      "Content-Type": "application/json",
      "Content-Disposition": `attachment; filename="trove-export-${user.id.slice(0, 8)}.json"`,
    },
  });
}
