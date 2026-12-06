# Trove

**Premium group-buy, made-to-order e-commerce for Egypt.**

Customers pay upfront for a product. When enough units are paid, Trove places the factory order. If the minimum isn't reached by the deadline, every customer is refunded automatically. No inventory, no risk.

> **Status:** Phase 1 (Foundation) complete — the app runs locally with every secret empty (demo mode), bilingual (Arabic RTL / English LTR), with lint, typecheck, 28 unit tests, and 9 e2e tests green in CI.

---

## Quick Start

```bash
git clone https://github.com/Cambric-software/trove.git
cd trove
npm install
cp .env.example .env.local   # fill in values as needed — all empty = demo mode
npm run dev
```

The app runs at [http://localhost:3000](http://localhost:3000) with mocked payments, shipping, and email. No credentials required.

---

## Stack

| Concern | Technology |
|---|---|
| Framework | Next.js 16 App Router + React Server Components |
| Language | TypeScript strict |
| Styling | Tailwind CSS + shadcn/ui + Radix UI |
| i18n | next-intl — Arabic (RTL, default) + English (LTR) |
| Database | Supabase Postgres with RLS |
| Realtime | Supabase Realtime |
| Payments | Paymob (cards, wallets, Fawry) — mock in demo mode |
| Shipping | Bosta — mock in demo mode |
| Email | Resend + React Email — console logs in demo mode |
| Search | Postgres FTS + pg_trgm (or Meilisearch via env var) |
| Testing | Vitest + Playwright + axe-core |
| CI | GitHub Actions |
| Hosting | Vercel + Supabase |

---

## Project Structure

```
src/app/           Next.js App Router pages
src/components/    React components (ui, product, campaign, checkout, admin, layout)
src/lib/           Pure utilities (money, dates, Arabic text, slugs)
src/server/        Services, providers (payment/shipping/email), background jobs
src/config/        Env schema, design tokens, routes
supabase/          Migrations and seed data
messages/          Translation files (ar.json, en.json)
emails/            React Email templates
tests/             Unit and e2e tests
docs/              Architecture and migration notes
```

See [`docs/structure.md`](docs/structure.md) for the full map.

---

## Setup

See [`SETUP.md`](SETUP.md) for a step-by-step checklist covering every environment variable, every third-party account, and Vercel deployment.

---

## Development Commands

```bash
npm run dev          # local dev server
npm run build        # production build
npm run lint         # ESLint
npm run typecheck    # tsc --noEmit
npm run test         # Vitest unit tests
npm run test:e2e     # Playwright e2e tests
npm run test:a11y    # axe accessibility checks
```

---

## Demo Mode

Leave every secret empty and the app runs in demo mode:

- **Payments:** A fake payment page simulates success or failure.
- **Shipping:** Fake tracking numbers are generated.
- **Email:** Templates are logged to the console instead of sent.
- **Turnstile:** Always passes; no widget is rendered.

An unobtrusive banner in the admin panel shows which integrations are mocked.

---

## Phases

| Phase | Scope | Status |
|---|---|---|
| 1 | Foundation: Next.js, Tailwind, i18n, Supabase, env, CI | ✅ |
| 2 | Data and rules: migrations, RLS, Postgres functions, seed data | 🔲 |
| 3 | Design system and shell: layout, navigation, component library | 🔲 |
| 4 | Catalog and discovery: categories, search, browse, campaign page | 🔲 |
| 5 | Cart, checkout, payments: full checkout flow with mock | 🔲 |
| 6 | Automation: jobs, cron, refunds, emails, notifications | 🔲 |
| 7 | Community and growth: reviews, Q&A, wishlist, referrals, SEO | 🔲 |
| 8 | Admin: dashboard, catalog, campaigns, orders, settings, CMS | 🔲 |
| 9 | Hardening: security, accessibility, performance, full test suite | 🔲 |
| 10 | Real integrations: Paymob, Bosta, Resend, Turnstile live | 🔲 |

---

## Contributing

- Conventional commits: `feat(scope): description`
- One logical commit per task
- Never commit secrets or `.env.local`
- Run `npm run lint && npm run typecheck && npm run test` before pushing
- See `.github/pull_request_template.md` for the PR checklist
