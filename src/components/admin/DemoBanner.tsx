"use client";

import { useState } from "react";
import { X, AlertTriangle, Info } from "lucide-react";
import { useTranslations } from "next-intl";

export interface DemoFeature {
  name: string;
  isWarning?: boolean;
}

interface DemoBannerProps {
  demoFeatures: DemoFeature[];
  hasRateLimitWarning: boolean;
}

/**
 * Dismissible admin banner that lists integrations running in demo mode.
 *
 * - Normal demo features: blue info styling
 * - Rate-limit production warning: orange warning styling (distinct)
 *
 * Visible only on admin routes when user is an admin.
 * This component is rendered server-side from the admin layout with
 * props derived from server-side env checks.
 */
export function DemoBanner({ demoFeatures, hasRateLimitWarning }: DemoBannerProps) {
  const [dismissed, setDismissed] = useState(false);
  const t = useTranslations("admin");

  if (dismissed) return null;
  if (demoFeatures.length === 0 && !hasRateLimitWarning) return null;

  return (
    <div
      role="alert"
      aria-live="polite"
      className="relative border-b border-border"
    >
      {/* Demo mode info section (blue) */}
      {demoFeatures.length > 0 && (
        <div className="bg-blue-50 dark:bg-blue-950/30 px-4 py-3">
          <div className="flex items-start gap-3 max-w-7xl mx-auto">
            <Info
              className="h-5 w-5 shrink-0 text-blue-600 dark:text-blue-400 mt-0.5"
              aria-hidden="true"
            />
            <div className="flex-1 min-w-0">
              <p className="text-sm font-medium text-blue-800 dark:text-blue-200">
                {t("demoMode")}
              </p>
              <p className="text-xs text-blue-700 dark:text-blue-300 mt-0.5">
                {t("demoModeDescription")}
              </p>
              <ul className="mt-1.5 flex flex-wrap gap-x-4 gap-y-1">
                {demoFeatures.map((feature) => (
                  <li
                    key={feature.name}
                    className="text-xs text-blue-600 dark:text-blue-400 before:content-['•'] before:me-1"
                  >
                    {feature.name}
                  </li>
                ))}
              </ul>
            </div>
            <button
              type="button"
              onClick={() => setDismissed(true)}
              className="shrink-0 rounded p-1 text-blue-600 hover:text-blue-800 hover:bg-blue-100 dark:text-blue-400 dark:hover:text-blue-200 dark:hover:bg-blue-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
              aria-label="Dismiss demo mode banner"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}

      {/* Rate limit production warning (orange — distinct from blue info) */}
      {hasRateLimitWarning && (
        <div className="bg-orange-50 dark:bg-orange-950/30 px-4 py-3 border-t border-orange-200 dark:border-orange-800">
          <div className="flex items-start gap-3 max-w-7xl mx-auto">
            <AlertTriangle
              className="h-5 w-5 shrink-0 text-orange-600 dark:text-orange-400 mt-0.5"
              aria-hidden="true"
            />
            <p className="flex-1 text-sm text-orange-800 dark:text-orange-200">
              {t("rateLimitWarning")}
            </p>
          </div>
        </div>
      )}
    </div>
  );
}

/**
 * Server-side helper: determine which integrations are in demo mode.
 * Call this in a server component; pass the result to DemoBanner.
 */
export function getDemoFeatures(): {
  features: DemoFeature[];
  hasRateLimitWarning: boolean;
} {
  const features: DemoFeature[] = [];

  if (!process.env.SUPABASE_SERVICE_ROLE_KEY) {
    features.push({ name: "Supabase (service role)" });
  }
  const paymentProvider = process.env.PAYMENT_PROVIDER;
  if (!paymentProvider || paymentProvider !== "paymob") {
    features.push({ name: "Payments (mock)" });
  }
  const shippingProvider = process.env.SHIPPING_PROVIDER;
  if (!shippingProvider || shippingProvider !== "bosta") {
    features.push({ name: "Shipping (mock)" });
  }
  if (!process.env.RESEND_API_KEY) {
    features.push({ name: "Email (console only)" });
  }
  if (!process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY) {
    features.push({ name: "Turnstile (always passes)" });
  }
  if (!process.env.NEXT_PUBLIC_POSTHOG_KEY) {
    features.push({ name: "Analytics (PostHog off)" });
  }
  if (!process.env.SENTRY_DSN) {
    features.push({ name: "Error tracking (Sentry off)" });
  }

  const hasRateLimitWarning =
    process.env.NODE_ENV === "production" &&
    !process.env.UPSTASH_REDIS_URL;

  // Also show rate limit as a demo feature in non-production
  if (!process.env.UPSTASH_REDIS_URL && process.env.NODE_ENV !== "production") {
    features.push({ name: "Rate limiting (in-memory)" });
  }

  return { features, hasRateLimitWarning };
}
