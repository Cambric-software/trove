# Trove — Project Structure

## Directory Map

```
trove/
├── .github/
│   ├── workflows/
│   │   └── ci.yml              # Lint, type-check, test, build, Playwright, Lighthouse
│   ├── CODEOWNERS
│   └── pull_request_template.md
│
├── src/
│   ├── app/                            # Next.js App Router
│   │   ├── [locale]/                   # next-intl locale wrapper
│   │   │   ├── layout.tsx              # Root layout (font, theme, analytics)
│   │   │   ├── page.tsx                # Homepage (dynamic sections)
│   │   │   ├── (shop)/                 # Public shop routes
│   │   │   │   ├── c/[slug]/           # Category browse
│   │   │   │   ├── p/[slug]/           # Campaign/product page
│   │   │   │   ├── search/             # Search results
│   │   │   │   ├── cart/               # Cart page
│   │   │   │   └── checkout/           # Checkout flow
│   │   │   ├── (account)/              # Authenticated customer routes
│   │   │   │   ├── account/
│   │   │   │   ├── orders/
│   │   │   │   ├── wishlist/
│   │   │   │   └── wallet/
│   │   │   ├── (auth)/                 # Auth pages
│   │   │   │   ├── login/
│   │   │   │   ├── signup/
│   │   │   │   └── reset-password/
│   │   │   └── (content)/              # CMS pages
│   │   │       ├── about/
│   │   │       ├── how-it-works/
│   │   │       ├── faq/
│   │   │       ├── terms/
│   │   │       ├── privacy/
│   │   │       └── refund-policy/
│   │   │
│   │   ├── admin/                      # Admin panel (no locale prefix)
│   │   │   ├── layout.tsx
│   │   │   ├── page.tsx                # Dashboard
│   │   │   ├── catalog/
│   │   │   ├── campaigns/
│   │   │   ├── orders/
│   │   │   ├── customers/
│   │   │   ├── fulfillment/
│   │   │   ├── refunds/
│   │   │   ├── content/
│   │   │   ├── settings/
│   │   │   └── design/                 # Component gallery (admin only)
│   │   │
│   │   └── api/
│   │       ├── webhooks/
│   │       │   ├── payment/            # Paymob webhook
│   │       │   └── shipping/           # Bosta webhook
│   │       ├── cron/
│   │       │   ├── close-campaigns/
│   │       │   ├── retry-refunds/
│   │       │   ├── expire-orders/
│   │       │   └── reconciliation/
│   │       ├── health/
│   │       └── search/
│   │
│   ├── components/
│   │   ├── ui/                         # shadcn/ui generated components
│   │   ├── product/
│   │   │   ├── ProductCard.tsx
│   │   │   ├── ProductGallery.tsx
│   │   │   ├── ProductVariantSelector.tsx
│   │   │   └── ProductSpecsTable.tsx
│   │   ├── campaign/
│   │   │   ├── CampaignProgress.tsx    # Live progress bar (Realtime)
│   │   │   ├── CampaignCountdown.tsx
│   │   │   ├── CampaignPriceTiers.tsx
│   │   │   ├── CampaignStatus.tsx
│   │   │   └── BuyBox.tsx              # Desktop sticky / mobile bottom bar
│   │   ├── checkout/
│   │   │   ├── CartItem.tsx
│   │   │   ├── AddressForm.tsx
│   │   │   ├── CouponField.tsx
│   │   │   ├── OrderSummary.tsx
│   │   │   └── PaymentMethodSelector.tsx
│   │   ├── admin/
│   │   │   ├── DataTable.tsx
│   │   │   ├── StatCard.tsx
│   │   │   ├── DemoBanner.tsx          # Shows which integrations are mocked
│   │   │   └── HomepageBuilder.tsx     # Drag-and-drop section reorder
│   │   └── layout/
│   │       ├── Header.tsx
│   │       ├── Footer.tsx
│   │       ├── MobileNav.tsx           # Bottom navigation
│   │       ├── MegaMenu.tsx            # Desktop mega-menu
│   │       ├── AnnouncementBar.tsx
│   │       └── LocaleSwitcher.tsx
│   │
│   ├── lib/
│   │   ├── money.ts                    # Integer money math
│   │   ├── dates.ts                    # Date helpers (deadline, countdown)
│   │   ├── arabic.ts                   # Arabic text normalization
│   │   ├── slugify.ts
│   │   ├── cn.ts                       # clsx + tailwind-merge
│   │   ├── csp.ts                      # CSP header builder
│   │   ├── rate-limit.ts               # Rate limiting (Upstash or in-memory)
│   │   └── constants.ts
│   │
│   ├── server/
│   │   ├── services/
│   │   │   ├── campaigns.ts
│   │   │   ├── orders.ts
│   │   │   ├── products.ts
│   │   │   ├── cart.ts
│   │   │   ├── search.ts
│   │   │   ├── reviews.ts
│   │   │   ├── notifications.ts
│   │   │   ├── wallet.ts
│   │   │   ├── coupons.ts
│   │   │   ├── settings.ts             # unstable_cache-backed settings service
│   │   │   ├── flags.ts                # Feature flags service
│   │   │   └── audit.ts
│   │   ├── providers/
│   │   │   ├── payment/
│   │   │   │   ├── interface.ts
│   │   │   │   ├── mock.ts
│   │   │   │   └── paymob.ts
│   │   │   ├── shipping/
│   │   │   │   ├── interface.ts
│   │   │   │   ├── mock.ts
│   │   │   │   └── bosta.ts
│   │   │   └── email/
│   │   │       ├── interface.ts
│   │   │       ├── mock.ts             # Logs to console
│   │   │       └── resend.ts
│   │   ├── jobs/
│   │   │   ├── close-campaigns.ts
│   │   │   ├── retry-refunds.ts
│   │   │   ├── expire-orders.ts
│   │   │   └── reconciliation.ts
│   │   └── db/
│   │       ├── client.ts               # Supabase server client
│   │       └── types.ts                # Generated database types
│   │
│   ├── proxy.ts                        # Next.js 16 Node-runtime proxy (session + locale)
│   │
│   └── config/
│       ├── env.ts                      # Zod env schema + validation
│       ├── site.ts                     # Site-level constants
│       ├── design-tokens.ts            # Color, type, spacing tokens
│       └── routes.ts                   # Typed route helpers
│
├── supabase/
│   ├── migrations/                     # 001_init.sql, 002_rls.sql, etc.
│   └── seed/
│       ├── 01_settings.sql
│       ├── 02_categories.sql
│       ├── 03_products.sql
│       ├── 04_campaigns.sql
│       └── 05_users.sql
│
├── messages/                           # next-intl translation files
│   ├── ar.json
│   └── en.json
│
├── emails/                             # React Email templates
│   ├── OrderConfirmation.tsx
│   ├── CampaignFunded.tsx
│   ├── CampaignFailed.tsx
│   ├── RefundIssued.tsx
│   └── Welcome.tsx
│
├── tests/
│   ├── unit/
│   │   ├── money.test.ts
│   │   ├── state-machines.test.ts
│   │   ├── coupon-rules.test.ts
│   │   ├── tier-pricing.test.ts
│   │   └── sql-functions.test.ts
│   └── e2e/
│       ├── browse-and-join.spec.ts
│       ├── checkout-mock-pay.spec.ts
│       ├── campaign-funds.spec.ts
│       ├── campaign-fails-refund.spec.ts
│       ├── admin-create-campaign.spec.ts
│       └── rtl-ltr.spec.ts
│
├── docs/
│   ├── architecture.md                 # System diagram and key decisions
│   ├── structure.md                    # This file — full directory map
│   └── migration-rollback.md           # Rollback notes per migration
│
├── public/
│   ├── fonts/
│   └── images/
│
├── .env.example
├── .env.local                          # git-ignored
├── .gitignore
├── SETUP.md
├── README.md
├── CODEOWNERS
├── next.config.ts
├── tailwind.config.ts
├── tsconfig.json
├── vitest.config.ts
├── playwright.config.ts
└── package.json
```

## Naming Conventions

| Thing | Convention | Example |
|---|---|---|
| React components | PascalCase file + export | `CampaignProgress.tsx` |
| Hooks | camelCase with `use` prefix | `useCampaignProgress.ts` |
| Services | camelCase file, named exports | `campaigns.ts` → `getCampaign()` |
| DB migrations | `NNN_description.sql` | `003_add_wallet_ledger.sql` |
| Env vars | SCREAMING_SNAKE_CASE | `PAYMOB_API_KEY` |
| Routes | kebab-case segments | `/how-it-works` |
| Translation keys | dot notation | `campaign.progress.funded` |
| Commits | Conventional Commits | `feat(campaign): add tier pricing` |

## Import Rules

- Absolute imports via `@/` alias pointing to `src/`.
- Server-only code in `src/server/` — never imported from client components.
- Use `server-only` package to guard server modules.
- Keep component files under 300 lines; extract sub-components when exceeded.

## State Management

- Server state: React Server Components + Supabase queries.
- Client state: `useState`/`useReducer` for local UI; Zustand for cart and notification state.
- No global client state for server data — use RSC + route refresh patterns.

## Error Handling

- Server actions return typed `{ data, error }` objects — never throw to the client.
- Route handlers return structured JSON errors with status codes.
- All errors are logged to Sentry in production.
- User-facing errors show friendly bilingual messages from translation files.

## File Size Limits

- Component files: max 300 lines
- Service files: max 400 lines
- Each SQL migration covers one concern
- One test file per source file

## What Goes Where

| Task | Location |
|---|---|
| Fetching data for a page | RSC in `src/app/` calling a service |
| Mutating data | Server Action in `src/app/` calling a service |
| Business logic | Service in `src/server/services/` |
| External API call | Provider in `src/server/providers/` |
| Background job | Handler in `src/server/jobs/` + cron endpoint in `src/app/api/cron/` |
| Pure utility | `src/lib/` |
| DB schema change | New file in `supabase/migrations/` |
| Translation string | `messages/ar.json` and `messages/en.json` |
| Design token | `src/config/design-tokens.ts` |
