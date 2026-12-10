/**
 * Shared helpers for auth API routes.
 */

const SUPPORTED_LOCALES = ["ar", "en"] as const;
type SupportedLocale = (typeof SUPPORTED_LOCALES)[number];

/** Validates and returns a safe locale, defaulting to "ar". */
export function safeLocale(raw: string | null): SupportedLocale {
  if (raw && (SUPPORTED_LOCALES as readonly string[]).includes(raw)) {
    return raw as SupportedLocale;
  }
  return "ar";
}

/**
 * Verifies a Cloudflare Turnstile token server-side.
 * Returns true (allow) when:
 *   - TURNSTILE_SECRET_KEY is not set (demo mode)
 *   - The token is valid according to Cloudflare
 * Returns false (reject) when:
 *   - TURNSTILE_SECRET_KEY is set AND the token is missing or invalid
 */
export async function verifyTurnstile(token: string | null | undefined): Promise<boolean> {
  const secret = process.env.TURNSTILE_SECRET_KEY;
  // Demo mode: skip verification.
  if (!secret) return true;

  // Secret is set: token is REQUIRED.
  if (!token) return false;

  try {
    const res = await fetch(
      "https://challenges.cloudflare.com/turnstile/v0/siteverify",
      {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({ secret, response: token }),
      },
    );
    const data = (await res.json()) as { success: boolean };
    return data.success;
  } catch {
    return false;
  }
}
