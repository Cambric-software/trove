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

See [`design.md`](../.kiro/specs/design.md#payment-flow) for the full payment flow diagram.

## Key Architecture Decisions

See [`design.md`](../.kiro/specs/design.md) ADR sections for all decisions with rationale.

### Why RSC + Server Actions instead of a separate API?
Keeps the data layer co-located with the UI. No duplicate API layer to maintain. RSCs stream HTML to the browser for fast FCP. Server Actions handle mutations with built-in CSRF protection from Next.js.

### Why Supabase instead of a separate Postgres + Auth service?
Single managed service: Postgres, Auth, Storage, Realtime, and RLS in one project. Supabase's RLS enforces data isolation at the database level, which is a stronger guarantee than application-level checks alone.

### Why Postgres functions for money-critical logic?
Row-level locking (`SELECT … FOR UPDATE`) in Postgres functions prevents race conditions when multiple payments arrive simultaneously and push paid_units past the threshold. Application-level checks with separate read/write operations cannot prevent this race.

### Why a service layer instead of direct DB calls in components?
Every external dependency (payment, shipping, email, search) can be replaced by a mock without touching any UI code. This is what enables demo mode with zero credentials.

## Migration Rollback Notes

See [`migration-rollback.md`](migration-rollback.md).
