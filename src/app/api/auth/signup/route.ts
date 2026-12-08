import { NextResponse } from "next/server";
import { createServerClient, type CookieOptions } from "@supabase/ssr";
import { cookies } from "next/headers";
import { z } from "zod";

const schema = z.object({
  email: z.string().email(),
  password: z.string().min(8),
  fullName: z.string().min(1),
  turnstileToken: z.string().optional(),
});

async function verifyTurnstile(token: string): Promise<boolean> {
  const secret = process.env.TURNSTILE_SECRET_KEY;
  if (!secret) return true; // demo mode: always pass
  const res = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ secret, response: token }),
  });
  const data = await res.json() as { success: boolean };
  return data.success;
}

export async function POST(request: Request) {
  const locale = new URL(request.url).searchParams.get("locale") ?? "ar";
  let body: FormData | null = null;
  try { body = await request.formData(); } catch {
    return NextResponse.redirect(new URL(`/${locale}/signup?error=invalid`, request.url));
  }

  const parsed = schema.safeParse({
    email: body.get("email"),
    password: body.get("password"),
    fullName: body.get("fullName"),
    turnstileToken: body.get("cf-turnstile-response") ?? undefined,
  });

  if (!parsed.success) {
    return NextResponse.redirect(new URL(`/${locale}/signup?error=validation`, request.url));
  }

  const { email, password, fullName, turnstileToken } = parsed.data;

  if (turnstileToken) {
    const valid = await verifyTurnstile(turnstileToken);
    if (!valid) {
      return NextResponse.redirect(new URL(`/${locale}/signup?error=bot`, request.url));
    }
  }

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

  const { error } = await supabase.auth.signUp({
    email,
    password,
    options: { data: { full_name: fullName } },
  });

  if (error) {
    return NextResponse.redirect(new URL(`/${locale}/signup?error=${encodeURIComponent(error.message)}`, request.url));
  }

  return NextResponse.redirect(new URL(`/${locale}?welcome=1`, request.url));
}
