import { z } from "zod";

/**
 * Environment variable schema.
 *
 * Required vars crash the app if missing.
 * Optional vars enable demo mode for that feature when empty.
 */

const envSchema = z.object({
  // ─── App ─────────────────────────────────────────────────────────────────
  NEXT_PUBLIC_SITE_URL: z.string().url().optional().or(z.literal("")),

  // ─── Supabase ────────────────────────────────────────────────────────────
  // Optional: when empty the app boots with a local/demo database and
  // /api/health reports db:"demo". Set them when connecting a real project.
  NEXT_PUBLIC_SUPABASE_URL: z.string().optional().default(""),
  NEXT_PUBLIC_SUPABASE_ANON_KEY: z.string().optional().default(""),
  SUPABASE_SERVICE_ROLE_KEY: z.string().optional().default(""),

  // ─── Payments ─────────────────────────────────────────────────────────────
  PAYMENT_PROVIDER: z
    .enum(["paymob", "mock", ""])
    .optional()
    .default(""),
  PAYMOB_API_KEY: z.string().optional().default(""),
  PAYMOB_PUBLIC_KEY: z.string().optional().default(""),
  PAYMOB_SECRET_KEY: z.string().optional().default(""),
  PAYMOB_HMAC_SECRET: z.string().optional().default(""),
  PAYMOB_INTEGRATION_ID_CARD: z.string().optional().default(""),
  PAYMOB_INTEGRATION_ID_WALLET: z.string().optional().default(""),
  PAYMOB_INTEGRATION_ID_FAWRY: z.string().optional().default(""),

  // ─── Shipping ─────────────────────────────────────────────────────────────
  SHIPPING_PROVIDER: z
    .enum(["bosta", "mock", ""])
    .optional()
    .default(""),
  BOSTA_API_KEY: z.string().optional().default(""),
  BOSTA_WEBHOOK_SECRET: z.string().optional().default(""),

  // ─── Email ────────────────────────────────────────────────────────────────
  RESEND_API_KEY: z.string().optional().default(""),
  EMAIL_FROM: z.string().optional().default(""),

  // ─── Auth ─────────────────────────────────────────────────────────────────
  GOOGLE_OAUTH_CLIENT_ID: z.string().optional().default(""),
  GOOGLE_OAUTH_CLIENT_SECRET: z.string().optional().default(""),

  // ─── Bot Protection ───────────────────────────────────────────────────────
  NEXT_PUBLIC_TURNSTILE_SITE_KEY: z.string().optional().default(""),
  TURNSTILE_SECRET_KEY: z.string().optional().default(""),

  // ─── Analytics ────────────────────────────────────────────────────────────
  NEXT_PUBLIC_POSTHOG_KEY: z.string().optional().default(""),
  NEXT_PUBLIC_POSTHOG_HOST: z.string().optional().default(""),

  // ─── Error Tracking ───────────────────────────────────────────────────────
  SENTRY_DSN: z.string().optional().default(""),
  SENTRY_AUTH_TOKEN: z.string().optional().default(""),

  // ─── Cron ────────────────────────────────────────────────────────────────
  CRON_SECRET: z.string().optional().default(""),

  // ─── Support ─────────────────────────────────────────────────────────────
  WHATSAPP_SUPPORT_NUMBER: z.string().optional().default(""),

  // ─── Search ──────────────────────────────────────────────────────────────
  SEARCH_PROVIDER: z
    .enum(["meilisearch", "postgres", ""])
    .optional()
    .default(""),
  MEILISEARCH_HOST: z.string().optional().default(""),
  MEILISEARCH_API_KEY: z.string().optional().default(""),

  // ─── CDN / Images ────────────────────────────────────────────────────────
  NEXT_PUBLIC_CDN_IMAGE_HOST: z.string().optional().default(""),

  // ─── Rate Limiting ────────────────────────────────────────────────────────
  UPSTASH_REDIS_URL: z.string().optional().default(""),
  UPSTASH_REDIS_TOKEN: z.string().optional().default(""),

  // ─── Node env ─────────────────────────────────────────────────────────────
  NODE_ENV: z
    .enum(["development", "test", "production"])
    .optional()
    .default("development"),
});

export type Env = z.infer<typeof envSchema>;

/**
 * Parsed and validated environment variables.
 * Call `validateEnv()` once at startup (server-side only).
 */
let _env: Env | null = null;

export function validateEnv(): Env {
  if (_env) return _env;

  const result = envSchema.safeParse(process.env);

  if (!result.success) {
    const missing = result.error.issues
      .filter((i) => i.message.includes("required"))
      .map((i) => i.path.join("."));

    if (missing.length > 0) {
      throw new Error(
        `Missing required environment variables: ${missing.join(", ")}`
      );
    }

    // Non-required failures are warnings only
    console.warn(
      "[env] Some optional env vars have unexpected values:",
      result.error.issues.map((i) => i.path.join(".")).join(", ")
    );
  }

  const env = result.success ? result.data : (process.env as unknown as Env);
  _env = env;

  // Log demo-mode features at startup (server only)
  if (typeof window === "undefined") {
    logDemoMode(env);
  }

  return env;
}

function logDemoMode(env: Env): void {
  const demoFeatures: string[] = [];

  if (!env.NEXT_PUBLIC_SUPABASE_URL || !env.NEXT_PUBLIC_SUPABASE_ANON_KEY) {
    demoFeatures.push("Database (demo — set NEXT_PUBLIC_SUPABASE_URL/ANON_KEY)");
  }
  if (!env.PAYMENT_PROVIDER || env.PAYMENT_PROVIDER !== "paymob") {
    demoFeatures.push("Payments (mock provider)");
  }
  if (!env.SHIPPING_PROVIDER || env.SHIPPING_PROVIDER !== "bosta") {
    demoFeatures.push("Shipping (mock provider)");
  }
  if (!env.RESEND_API_KEY) {
    demoFeatures.push("Email (console logging only)");
  }
  if (!env.NEXT_PUBLIC_TURNSTILE_SITE_KEY) {
    demoFeatures.push("Turnstile bot protection (always passes)");
  }
  if (!env.UPSTASH_REDIS_URL) {
    demoFeatures.push("Rate limiting (in-memory, single-process)");
  }
  if (!env.NEXT_PUBLIC_POSTHOG_KEY) {
    demoFeatures.push("Analytics (PostHog disabled)");
  }
  if (!env.SENTRY_DSN) {
    demoFeatures.push("Error tracking (Sentry disabled)");
  }
  if (!env.SEARCH_PROVIDER || env.SEARCH_PROVIDER !== "meilisearch") {
    demoFeatures.push("Search (Postgres FTS)");
  }

  if (demoFeatures.length > 0) {
    console.info("[trove] Demo mode active for:");
    demoFeatures.forEach((f) => console.info(`  • ${f}`));
  }
}

/**
 * Returns true when this feature's secret is configured.
 */
export const isConfigured = {
  supabase: () =>
    Boolean(
      process.env.NEXT_PUBLIC_SUPABASE_URL &&
        process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
    ),
  payments: () => process.env.PAYMENT_PROVIDER === "paymob",
  shipping: () => process.env.SHIPPING_PROVIDER === "bosta",
  email: () => Boolean(process.env.RESEND_API_KEY),
  turnstile: () => Boolean(process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY),
  redis: () => Boolean(process.env.UPSTASH_REDIS_URL),
  posthog: () => Boolean(process.env.NEXT_PUBLIC_POSTHOG_KEY),
  sentry: () => Boolean(process.env.SENTRY_DSN),
  meilisearch: () => process.env.SEARCH_PROVIDER === "meilisearch",
};
