import { NextResponse, type NextRequest } from "next/server";
import { createServerClient, type CookieOptions } from "@supabase/ssr";
import createIntlMiddleware from "next-intl/middleware";
import { routing } from "@/i18n/routing";

/**
 * Next.js 16 Node-runtime proxy.
 * Exported as `proxy` (not `middleware`).
 *
 * Responsibilities (in order):
 * 1. Rate limiting — applied before anything else; requests over limit get 429.
 * 2. Maintenance mode — public routes redirect to /maintenance when on.
 * 3. Supabase session refresh — keeps auth tokens alive.
 * 4. next-intl locale detection and redirect.
 */

const intlMiddleware = createIntlMiddleware(routing);

/** Paths that bypass maintenance mode (health checks, admin, static assets). */
function isMaintenanceExempt(pathname: string): boolean {
  return (
    pathname.startsWith("/api/health") ||
    pathname.startsWith("/admin") ||
    pathname.startsWith("/maintenance") ||
    pathname.startsWith("/_next") ||
    pathname.startsWith("/favicon")
  );
}

export async function proxy(request: NextRequest): Promise<NextResponse> {
  const { pathname } = request.nextUrl;

  // -- 1. Rate limiting -------------------------------------------------------
  // The rate-limit module is imported lazily so it only loads when needed.
  // It is a no-op in demo mode (no UPSTASH_REDIS_URL).
  const { rateLimit } = await import("@/lib/rate-limit");
  const rlResult = await rateLimit(request);
  if (rlResult) return rlResult; // 429 response

  // -- 2. Maintenance mode ----------------------------------------------------
  // We read the maintenance_mode setting without hitting Supabase on every
  // request: the value is cached by unstable_cache with a 60 s TTL.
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

    // Refresh session; tokens are written via the cookie hooks above.
    await supabase.auth.getUser();
  }

  // -- 4. next-intl locale detection ------------------------------------------
  const intlResponse = intlMiddleware(request);

  // If intl wants to redirect (unprefixed path), carry over session cookies.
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
  matcher: [
    // Match all pathnames except static files, Next internals, and API
    // routes (API routes don't need locale handling).
    "/((?!_next|_vercel|api/|.*\\..*).*)",
  ],
};
