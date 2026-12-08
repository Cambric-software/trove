"use client";

import { useState } from "react";
import { X, AlertTriangle } from "lucide-react";
import { useTranslations } from "next-intl";
import { isRateLimitInDemoMode } from "@/lib/rate-limit";

interface DemoFeature {
  key: string;
  label: string;
}

interface DemoBannerProps {
  features: DemoFeature[];
}

/** Shows which integrations are running in mock/demo mode.
 *  Visible only on admin routes when user has an admin role.
 *  Also shows an orange warning when rate limiting has no Redis in production.
 */
export function DemoBanner({ features }: DemoBannerProps) {
  const [dismissed, setDismissed] = useState(false);
  const t = useTranslations("admin");
  const rateLimitWarning = isRateLimitInDemoMode();

  if (dismissed || (features.length === 0 && !rateLimitWarning)) return null;

  return (
    <aside
      role="status"
      aria-live="polite"
      className="relative border-b border-border bg-amber-50 dark:bg-amber-950/30 px-4 py-3 text-sm"
    >
      <div className="container flex items-start gap-3">
        <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" aria-hidden="true" />
        <div className="flex-1 space-y-1">
          {features.length > 0 && (
            <>
              <p className="font-medium text-amber-800 dark:text-amber-200">
                {t("demoMode")}: {t("demoModeDescription")}
              </p>
              <ul className="list-disc list-inside text-amber-700 dark:text-amber-300 space-y-0.5">
                {features.map((f) => (
                  <li key={f.key}>{f.label}</li>
                ))}
              </ul>
            </>
          )}
          {rateLimitWarning && (
            <p className="mt-1 text-orange-700 dark:text-orange-300 font-medium">
              ⚠ {t("rateLimitWarning")}
            </p>
          )}
        </div>
        <button
          onClick={() => setDismissed(true)}
          aria-label="Dismiss"
          className="shrink-0 rounded p-0.5 text-amber-600 hover:bg-amber-100 dark:hover:bg-amber-900"
        >
          <X className="h-4 w-4" />
        </button>
      </div>
    </aside>
  );
}
