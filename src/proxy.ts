import { NextResponse, type NextRequest } from "next/server";
import { createServerClient, type CookieOptions } from "@supabase/ssr";
import createIntlMiddleware from "next-intl/middleware";
import { routing } from "@/i18n/routing";

/**
 * Next.js 16 Node-runtime proxy.
 * Exported as `proxy` (not `middleware`).
 *
 * Responsibilities (in order):
 * 1. Supabase session refresh - keeps auth tokens alive across requests.
 * 2. next-intl locale detection and redirect.
 */

const intlMiddleware = createIntlMiddleware(routing);

export async function proxy(request: NextRequest): Promise<NextResponse> {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
  const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "";

  let response = NextResponse.next({ request });

  // -- 1. Supabase session refresh -----------------------------------------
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

  // -- 2. next-intl locale detection ----------------------------------------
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
    // routes (API routes don't need locale handling or session cookies
    // refreshed via redirects).
    "/((?!_next|_vercel|api/|.*\\..*).*)",
  ],
};
