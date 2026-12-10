import { NextResponse, type NextRequest } from "next/server";
import { autocomplete } from "@/server/services/search";
import { rateLimit } from "@/lib/rate-limit";

/**
 * GET /api/search?q=...&locale=ar
 * Returns autocomplete suggestions (max 6).
 */
export async function GET(request: NextRequest) {
  const limited = await rateLimit(request);
  if (limited) return limited;

  const q = request.nextUrl.searchParams.get("q") ?? "";
  // locale param used in Phase 6 for personalised results
  // const locale = request.nextUrl.searchParams.get("locale") ?? "ar";

  if (q.trim().length < 2) {
    return NextResponse.json([]);
  }

  const results = await autocomplete(q.trim(), 6);
  return NextResponse.json(results, {
    headers: { "Cache-Control": "no-store" },
  });
}
