import { NextResponse } from "next/server";
import { createServerClient, type CookieOptions } from "@supabase/ssr";
import { cookies } from "next/headers";
import { z } from "zod";

const schema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
  turnstileToken: z.string().optional(),
});

async function verifyTurnstile(token: string): Promise<boolean> {
  const secret = process.env.TURNSTILE_SECRET_KEY;
  if (!secret) return true;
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
    return NextResponse.redirect(new URL(`/${locale}/login?error=invalid`, request.url));
  }

  const parsed = schema.safeParse({
    email: body.get("email"),
    password: body.get("password"),
    turnstileToken: body.get("cf-turnstile-response") ?? undefined,
  });

  if (!parsed.success) {
    return NextResponse.redirect(new URL(`/${locale}/login?error=validation`, request.url));
  }

  const { email, password, turnstileToken } = parsed.data;

  if (turnstileToken) {
    const valid = await verifyTurnstile(turnstileToken);
    if (!valid) {
      return NextResponse.redirect(new URL(`/${locale}/login?error=bot`, request.url));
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

  const { error } = await supabase.auth.signInWithPassword({ email, password });

  if (error) {
    return NextResponse.redirect(new URL(`/${locale}/login?error=${encodeURIComponent(error.message)}`, request.url));
  }

  return NextResponse.redirect(new URL(`/${locale}`, request.url));
}
