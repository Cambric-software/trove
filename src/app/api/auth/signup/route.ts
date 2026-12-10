import { NextResponse } from "next/server";
import { createServerClient, type CookieOptions } from "@supabase/ssr";
import { cookies } from "next/headers";
import { z } from "zod";
import { safeLocale, verifyTurnstile } from "@/lib/auth-helpers";
import { rateLimit } from "@/lib/rate-limit";

const schema = z.object({
  email: z.string().email(),
  password: z.string().min(8),
  fullName: z.string().min(1),
  turnstileToken: z.string().nullish(),
});

export async function POST(request: Request) {
  const limited = await rateLimit(request as Parameters<typeof rateLimit>[0]);
  if (limited) return limited;

  const locale = safeLocale(new URL(request.url).searchParams.get("locale"));

  let body: FormData | null = null;
  try { body = await request.formData(); } catch {
    return NextResponse.redirect(new URL(`/${locale}/signup?error=invalid`, request.url));
  }

  const parsed = schema.safeParse({
    email: body.get("email"),
    password: body.get("password"),
    fullName: body.get("fullName"),
    turnstileToken: body.get("cf-turnstile-response"),
  });

  if (!parsed.success) {
    return NextResponse.redirect(new URL(`/${locale}/signup?error=validation`, request.url));
  }

  const { email, password, fullName, turnstileToken } = parsed.data;

  // Turnstile: required when secret key is configured.
  const turnstileOk = await verifyTurnstile(turnstileToken);
  if (!turnstileOk) {
    return NextResponse.redirect(new URL(`/${locale}/signup?error=bot`, request.url));
  }

  const cookieStore = await cookies();
  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL ?? "",
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "",
    {
      cookies: {
        getAll() { return cookieStore.getAll(); },
        setAll(cs: { name: string; value: string; options?: CookieOptions }[]) {
          cs.forEach(({ name, value, options }) => cookieStore.set(name, value, options));
        },
      },
    },
  );

  const { error } = await supabase.auth.signUp({
    email,
    password,
    options: { data: { full_name: fullName } },
  });

  if (error) {
    return NextResponse.redirect(
      new URL(`/${locale}/signup?error=${encodeURIComponent(error.message)}`, request.url),
    );
  }

  return NextResponse.redirect(new URL(`/${locale}?welcome=1`, request.url));
}
