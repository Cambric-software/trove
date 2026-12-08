import { NextResponse, type NextRequest } from "next/server";
import { createServerClient, type CookieOptions } from "@supabase/ssr";
import createIntlMiddleware from "next-intl/middleware";
import { routing } from "@/i18n/routing";

/**
 * Next.js 16 Node-runtime proxy.
 * Exported as `proxy` (not `middleware`).
 *
 * Responsibilities (in order):
 * 1. Rate limiting — applied only to matched paths (see `config.matcher`).
 *    /api/webhooks/*, /api/cron/*, /api/health, and /admin are excluded
 *    via the matcher pattern so this function never sees them.
 * 2. Maintenance mode — public routes rewrite to /maintenance when on.
 *    /admin, /maintenance itself, /_next, and /favicon are exempt.
 * 3. Supabase session refresh.
 * 4. next-intl locale detection and redirect.
 *
 * Client IP is read from x-forwarded-for (first value), then x-real-ip,
 * then falls back to "anonymous". Only the rateLimit() function uses it.
 */

const intlMiddleware = createIntlMiddleware(routing);

/** Paths that bypass maintenance mode (admin panel, maintenance page itself,
 *  Next internals, favicon). /api/* is already excluded by the matcher. */
function isMaintenanceExempt(pathname: string): boolean {
  return (
    pathname.startsWith("/admin") ||
    pathname.startsWith("/maintenance") ||
    pathname.startsWith("/_next") ||
    pathname.startsWith("/favicon")
  );
}

export async function proxy(request: NextRequest): Promise<NextResponse> {
  const { pathname } = request.nextUrl;

  // -- 1. Rate limiting -------------------------------------------------------
  // Only runs on paths matched by config.matcher (which excludes /api/*,
  // /_next, _vercel, and static-asset paths). Webhooks, cron, and health
  // endpoints are therefore never rate-limited.
  const { rateLimit } = await import("@/lib/rate-limit");
  const rlResult = await rateLimit(request);
  if (rlResult) return rlResult; // 429 response

  // -- 2. Maintenance mode ----------------------------------------------------
  if (!isMaintenanceExempt(pathname)) {
    try {
      const { getSetting } = await import("@/server/services/settings");
      const maintenance = await getSetting<boolean>("maintenance_mode", false);
      if (maintenance) {
        const url = request.nextUrl.clone();
        url.pathname = "/maintenance";
        return NextResponse.rewrite(url);
      }
    } catch {
      // If settings are unavailable, proceed normally.
    }
  }

  // -- 3. Supabase session refresh --------------------------------------------
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
  const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "";

  let response = NextResponse.next({ request });

  if (supabaseUrl && supabaseAnonKey) {
    const supabase = createServerClient(supabaseUrl, supabaseAnonKey, {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet: { name: string; value: string; options?: CookieOptions }[]) {
          cookiesToSet.forEach(({ name, value }) =>
            request.cookies.set(name, value),
          );
          response = NextResponse.next({ request });
          cookiesToSet.forEach(({ name, value, options }) =>
            response.cookies.set(name, value, options),
          );
        },
      },
    });

    await supabase.auth.getUser();
  }

  // -- 4. next-intl locale detection ------------------------------------------
  const intlResponse = intlMiddleware(request);

  if (intlResponse.status !== 200) {
    response.cookies.getAll().forEach((cookie) => {
      intlResponse.cookies.set(cookie.name, cookie.value, {
        httpOnly: cookie.httpOnly,
        sameSite: cookie.sameSite as "strict" | "lax" | "none" | undefined,
        secure: cookie.secure,
        path: cookie.path,
      });
    });
    return intlResponse;
  }

  return response;
}

export const config = {
  /**
   * Matches all public app routes EXCEPT:
   *   - _next/*         Next.js internals / static assets
   *   - _vercel/*       Vercel internals
   *   - api/*           All API routes (webhooks, cron, health, search, etc.)
   *   - admin/*         Admin panel (handled without locale/rate-limit)
   *   - Files with an extension (images, fonts, etc.)
   *
   * This guarantees /api/webhooks/*, /api/cron/*, /api/health, and /admin
   * are NEVER touched by rate limiting or maintenance mode rewrites.
   */
  matcher: [
    "/((?!_next|_vercel|api/|admin|.*\\..*).*)",
  ],
};
