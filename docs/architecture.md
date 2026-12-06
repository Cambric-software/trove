# Trove — Architecture

## System Diagram

```
┌─────────────────────────────────────────────────────────────┐
│                        Vercel Edge                           │
│  ┌──────────────┐   ┌──────────────┐   ┌─────────────────┐  │
│  │  Next.js App │   │  ISR Cache   │   │  Vercel Cron    │  │
│  │  App Router  │   │  (CDN)       │   │  (5 jobs)       │  │
│  └──────┬───────┘   └──────────────┘   └────────┬────────┘  │
└─────────┼───────────────────────────────────────┼───────────┘
          │                                       │
          ▼                                       ▼
┌─────────────────────────────────────────────────────────────┐
│                       Supabase                               │
│  ┌────────────┐  ┌──────────┐  ┌──────────┐  ┌──────────┐  │
│  │  Postgres  │  │   Auth   │  │ Storage  │  │ Realtime │  │
│  │  + RLS     │  │  (JWT)   │  │(images)  │  │(progress)│  │
│  └────────────┘  └──────────┘  └──────────┘  └──────────┘  │
└─────────────────────────────────────────────────────────────┘
          │
          ▼
┌──────────────────────────────────────────────────────────────┐
│                    External Providers                         │
│  Paymob (payments)  Bosta (shipping)  Resend (email)         │
│  Cloudflare Turnstile (bot protection)                       │
│  PostHog (analytics)  Sentry (errors)                        │
└──────────────────────────────────────────────────────────────┘
```

## Request Flow: Campaign Page

1. Browser requests `/ar/p/camp-awesome-tshirt`
2. Next.js matches the route, runs the RSC on the edge
3. RSC calls `campaignService.getCampaignBySlug('camp-awesome-tshirt')`
4. Service queries Supabase Postgres (uses ISR cache for 30 s)
5. RSC renders HTML with campaign data embedded
6. Browser receives HTML + minimal JS
7. `CampaignProgress` client component subscribes to Supabase Realtime for `paid_units` updates
8. Progress bar updates in real time as other users join

## Request Flow: Checkout

```
1. Customer clicks "Pay" in checkout
2. Server Action validates cart, creates order(s) in pending_payment, creates a payments row
3. Server Action calls PaymentProvider.createPayment() → returns hosted page URL
4. Browser redirects to the provider's hosted payment page
5. Customer completes payment
6. Provider sends a webhook to /api/webhooks/payment
7. Route handler verifies the HMAC signature, appends to payment_events audit log
8. mark_payment_paid() Postgres function runs in one transaction:
   - Locks the payments row; checks idempotency via provider_event_id
   - For each linked order/campaign: marks order paid, increments paid_units
   - Sets campaign funded when paid_units >= min_units
   - Sets campaign closed when paid_units == max_units
9. Route handler responds 200 immediately
10. Customer return URL page reads order status from DB only
```

## Key Architecture Decisions

### Why RSC + Server Actions instead of a separate API?
Keeps the data layer co-located with the UI. No duplicate API layer to maintain. RSCs stream HTML to the browser for fast FCP. Server Actions handle mutations with built-in CSRF protection from Next.js.

### Why Supabase instead of a separate Postgres + Auth service?
Single managed service: Postgres, Auth, Storage, Realtime, and RLS in one project. Supabase's RLS enforces data isolation at the database level, which is a stronger guarantee than application-level checks alone.

### Why Postgres functions for money-critical logic?
Row-level locking (`SELECT … FOR UPDATE`) in Postgres functions prevents race conditions when multiple payments arrive simultaneously and push paid_units past the threshold. Application-level checks with separate read/write operations cannot prevent this race.

### Why a service layer instead of direct DB calls in components?
Every external dependency (payment, shipping, email, search) can be replaced by a mock without touching any UI code. This is what enables demo mode with zero credentials.

### Why `unstable_cache` for settings and feature flags?
Settings must survive deployments. The `use cache` directive keys entries to the build ID, so a new deploy would reset all settings. `unstable_cache` with `revalidateTag` invalidates on admin writes regardless of build ID, which is the correct behaviour for database-driven configuration.

### Why proxy.ts instead of middleware.ts?
Next.js 16 renames the Node-runtime request interceptor from `middleware.ts` to `proxy.ts`. We use the Node runtime (not edge) because Supabase's server-side client requires it. The `proxy` export handles both session refresh and locale detection in one file.

## Migration Rollback Notes

See [`migration-rollback.md`](migration-rollback.md).
