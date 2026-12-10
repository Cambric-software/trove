/**
 * apply-rate-limit.ts
 * Re-exports rateLimit for use inside Route Handlers.
 * Exempt paths (/api/webhooks/*, /api/cron/*, /api/health) are never
 * passed to this function — callers decide whether they need limiting.
 */
export { rateLimit as applyRateLimit } from "@/lib/rate-limit";
