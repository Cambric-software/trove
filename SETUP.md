# Trove — Setup Checklist

Work through this checklist in order. The app boots fully with every variable empty (demo mode). Add real credentials only when you're ready for each integration.

---

## Prerequisites

- Node.js 20+
- Git
- A GitHub account
- A Vercel account (free tier works for development)
- A Supabase account (free tier works)

---

## 1. Local Development

```bash
git clone https://github.com/Cambric-software/trove.git
cd trove
npm install
cp .env.example .env.local   # already done if you're reading this
npm run dev
```

Open [http://localhost:3000](http://localhost:3000). You should see the Trove homepage in demo mode.

Check [http://localhost:3000/api/health](http://localhost:3000/api/health). You should see `{ "status": "ok", "db": "demo" }` (or `"connected"` once Supabase is configured).

---

## 2. Supabase Setup

**Variables:** `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`

1. Go to [supabase.com](https://supabase.com) and create a new project.
   - Choose the region closest to Egypt (e.g. `eu-central-1`).
   - Save the database password somewhere safe.

2. Once the project is ready, go to **Settings → API**.
   - Copy the **Project URL** → `NEXT_PUBLIC_SUPABASE_URL`
   - Copy the **anon public** key → `NEXT_PUBLIC_SUPABASE_ANON_KEY`
   - Copy the **service_role** key → `SUPABASE_SERVICE_ROLE_KEY`

3. Run migrations:
   ```bash
   npx supabase login
   npx supabase link --project-ref YOUR_PROJECT_REF
   npx supabase db push
   ```

4. Run seed data:
   ```bash
   npx supabase db execute --file supabase/seed/01_settings.sql
   npx supabase db execute --file supabase/seed/02_categories.sql
   npx supabase db execute --file supabase/seed/03_products.sql
   npx supabase db execute --file supabase/seed/04_campaigns.sql
   npx supabase db execute --file supabase/seed/05_users.sql
   ```

5. Test: `GET /api/health` should return `"db": "connected"`.

---

## 3. Google OAuth (optional — for social login)

**Variables:** `GOOGLE_OAUTH_CLIENT_ID`, `GOOGLE_OAUTH_CLIENT_SECRET`

1. Go to [console.cloud.google.com](https://console.cloud.google.com).
2. Create a project or select an existing one.
3. Go to **APIs & Services → Credentials → Create Credentials → OAuth 2.0 Client ID**.
4. Application type: **Web application**.
5. Add authorized redirect URI: `https://YOUR_SUPABASE_PROJECT_REF.supabase.co/auth/v1/callback`
6. Copy **Client ID** → `GOOGLE_OAUTH_CLIENT_ID`
7. Copy **Client Secret** → `GOOGLE_OAUTH_CLIENT_SECRET`
8. In Supabase Dashboard → Authentication → Providers → Google, paste both values.

---

## 4. Paymob (Egypt payments)

**Variables:** `PAYMENT_PROVIDER`, `PAYMOB_API_KEY`, `PAYMOB_PUBLIC_KEY`, `PAYMOB_SECRET_KEY`, `PAYMOB_HMAC_SECRET`, `PAYMOB_INTEGRATION_ID_CARD`, `PAYMOB_INTEGRATION_ID_WALLET`, `PAYMOB_INTEGRATION_ID_FAWRY`

1. Create a merchant account at [paymob.com](https://paymob.com).
2. Wait for account approval from Paymob (can take 1–3 business days).
3. Once approved, log in to the Paymob Dashboard.
4. Go to **Settings → Account Info** → copy **API Key** → `PAYMOB_API_KEY`
5. Go to **Settings** → copy **Public Key** → `PAYMOB_PUBLIC_KEY`
6. Go to **Settings** → copy **Secret Key** → `PAYMOB_SECRET_KEY`
7. Go to **Developers → Webhooks** → copy **HMAC Secret** → `PAYMOB_HMAC_SECRET`
8. Go to **Integrations** → note the integration IDs for each payment method:
   - Card integration ID → `PAYMOB_INTEGRATION_ID_CARD`
   - Mobile Wallet integration ID → `PAYMOB_INTEGRATION_ID_WALLET`
   - Fawry integration ID → `PAYMOB_INTEGRATION_ID_FAWRY` (optional)
9. Set `PAYMENT_PROVIDER=paymob`
10. Test: use Paymob's test card numbers in sandbox mode.

**How to test:** Use Paymob sandbox credentials (separate dashboard) first. Card: `4987654321098769`, any future expiry, any CVV.

---

## 5. Bosta (Egypt shipping)

**Variables:** `SHIPPING_PROVIDER`, `BOSTA_API_KEY`, `BOSTA_WEBHOOK_SECRET`

1. Create a business account at [bosta.co](https://bosta.co).
2. Wait for account verification.
3. Log in → go to **Settings → API Keys** → create a new key → `BOSTA_API_KEY`
4. Go to **Webhooks** → create a webhook pointing to `https://yourdomain.com/api/webhooks/shipping` → copy the secret → `BOSTA_WEBHOOK_SECRET`
5. Set `SHIPPING_PROVIDER=bosta`
6. Test: create a test delivery from admin → fulfillment.

---

## 6. Resend (transactional email)

**Variables:** `RESEND_API_KEY`, `EMAIL_FROM`

1. Create an account at [resend.com](https://resend.com).
2. Go to **API Keys → Create API Key** → `RESEND_API_KEY`
3. Go to **Domains → Add Domain** → verify your sending domain via DNS records.
4. Set `EMAIL_FROM=Trove <noreply@yourdomain.com>`
5. Test: trigger an order confirmation in the admin panel → check the email.

---

## 7. Cloudflare Turnstile (bot protection)

**Variables:** `NEXT_PUBLIC_TURNSTILE_SITE_KEY`, `TURNSTILE_SECRET_KEY`

1. Log in to [dash.cloudflare.com](https://dash.cloudflare.com).
2. Go to **Turnstile → Add Site**.
3. Enter your domain. Widget type: **Managed** (recommended).
4. Copy **Site Key** → `NEXT_PUBLIC_TURNSTILE_SITE_KEY`
5. Copy **Secret Key** → `TURNSTILE_SECRET_KEY`
6. Test: sign up on the live site — no bot challenge should appear for normal users.

---

## 8. PostHog (analytics)

**Variables:** `NEXT_PUBLIC_POSTHOG_KEY`, `NEXT_PUBLIC_POSTHOG_HOST`

1. Create an account at [posthog.com](https://posthog.com) (or self-host).
2. Create a new project → **Project Settings** → copy **Project API Key** → `NEXT_PUBLIC_POSTHOG_KEY`
3. Set `NEXT_PUBLIC_POSTHOG_HOST=https://app.posthog.com` (or your self-hosted URL).

---

## 9. Sentry (error tracking)

**Variables:** `SENTRY_DSN`, `SENTRY_AUTH_TOKEN`

1. Create an account at [sentry.io](https://sentry.io).
2. Create a new **Next.js** project.
3. Go to **Project Settings → Client Keys** → copy **DSN** → `SENTRY_DSN`
4. Go to **Settings → Auth Tokens → Create Token** (scope: `project:releases`) → `SENTRY_AUTH_TOKEN`

---

## 10. Cron Secret

**Variable:** `CRON_SECRET`

Generate a random 32-byte hex string:
```bash
openssl rand -hex 32
```
Paste the output → `CRON_SECRET`

This value must also be added to Vercel so Vercel Cron can call your endpoints.

---

## 11. WhatsApp Support

**Variable:** `WHATSAPP_SUPPORT_NUMBER`

Enter your Egyptian WhatsApp business number in international format without `+` or spaces.
Example: `201001234567`

---

## 12. Meilisearch (optional — enhanced search)

**Variables:** `SEARCH_PROVIDER`, `MEILISEARCH_HOST`, `MEILISEARCH_API_KEY`

1. Deploy Meilisearch (Railway, fly.io, or meilisearch.com cloud).
2. Set `SEARCH_PROVIDER=meilisearch`
3. Set `MEILISEARCH_HOST=https://your-meilisearch-host.com`
4. Set `MEILISEARCH_API_KEY=your-master-key`

Leave `SEARCH_PROVIDER` empty to use the built-in Postgres full-text search.

---

## Vercel Deployment

1. Push your repo to GitHub (already done).
2. Go to [vercel.com](https://vercel.com) → **New Project** → import the GitHub repo.
3. Framework preset: **Next.js** (auto-detected).
4. Go to **Settings → Environment Variables** and add every variable from `.env.local`.
   - For `CRON_SECRET`: add it here too.
   - Vercel Cron reads cron schedule from `vercel.json` — it is already configured.
5. Go to **Settings → Functions** → set region to `fra1` (Frankfurt, closest to Egypt with Vercel).
6. Deploy.

### Vercel Cron Configuration

`vercel.json` already defines the cron jobs:
```json
{
  "crons": [
    { "path": "/api/cron/expire-orders",    "schedule": "* * * * *"    },
    { "path": "/api/cron/close-campaigns",  "schedule": "*/5 * * * *"  },
    { "path": "/api/cron/retry-refunds",    "schedule": "*/10 * * * *" },
    { "path": "/api/cron/reconciliation",   "schedule": "0 2 * * *"    }
  ]
}
```

Vercel will call these endpoints with `Authorization: Bearer YOUR_CRON_SECRET`. Make sure `CRON_SECRET` is set in Vercel environment variables.

---

## Verifying Everything Works

| Check | URL / Command |
|---|---|
| App loads | `https://yourdomain.com` |
| Health endpoint | `https://yourdomain.com/api/health` |
| Arabic RTL | `https://yourdomain.com/ar` |
| English LTR | `https://yourdomain.com/en` |
| Admin panel | `https://yourdomain.com/admin` |
| Mock payment | Add to cart → checkout → pay → see order |
| Sitemap | `https://yourdomain.com/sitemap.xml` |
| Robots | `https://yourdomain.com/robots.txt` |

---

## Adding a New Environment Variable Later

1. Add it to `.env.example` with an empty value and a comment.
2. Add it to `src/config/env.ts` Zod schema.
3. Add demo-mode fallback if applicable.
4. Document it in this `SETUP.md`.
5. Add it to Vercel environment variables.
6. Never commit `.env.local`.
