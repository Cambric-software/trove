"use client";

import { useEffect, useState, useRef } from "react";
import { Progress } from "@/components/ui/progress";
import { useTranslations } from "next-intl";
import { createClient } from "@supabase/supabase-js";

interface CampaignProgressProps {
  campaignId: string;
  initialPaidUnits: number;
  minUnits: number;
  maxUnits: number | null;
  status: string;
}

/**
 * Live campaign progress bar.
 * Subscribes to Supabase Realtime for paid_units updates.
 * Falls back to static display in demo mode (no Supabase URL).
 */
export function CampaignProgress({
  campaignId,
  initialPaidUnits,
  minUnits,
  maxUnits,
  status: _status,
}: CampaignProgressProps) {
  const t = useTranslations("campaign");
  const [paidUnits, setPaidUnits] = useState(initialPaidUnits);
  const channelRef = useRef<ReturnType<ReturnType<typeof createClient>["channel"]> | null>(null);

  useEffect(() => {
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    if (!url || !key) return; // demo mode — no live updates

    const sb = createClient(url, key);
    const channel = sb
      .channel(`campaign-progress-${campaignId}`)
      .on(
        "postgres_changes",
        {
          event: "UPDATE",
          schema: "public",
          table: "campaigns",
          filter: `id=eq.${campaignId}`,
        },
        (payload) => {
          const updated = payload.new as { paid_units: number };
          if (typeof updated.paid_units === "number") {
            setPaidUnits(updated.paid_units);
          }
        },
      )
      .subscribe();

    channelRef.current = channel;
    return () => {
      sb.removeChannel(channel);
    };
  }, [campaignId]);

  const _target = maxUnits ?? minUnits; // used in Phase 4 max-cap display
  const percentage = Math.min(100, Math.round((paidUnits / minUnits) * 100));
  const isFunded = paidUnits >= minUnits;

  return (
    <div className="space-y-2">
      {/* Live region so screen readers announce updates */}
      <div
        role="status"
        aria-live="polite"
        aria-atomic="true"
        className="flex items-center justify-between text-sm"
      >
        <span className="font-medium text-foreground">
          {isFunded ? (
            <span className="text-green-600 dark:text-green-400">
              ✓ {t("funded")}
            </span>
          ) : (
            t("progress")
          )}
        </span>
        <span className="text-muted-foreground">
          <span className="font-semibold text-foreground">{paidUnits}</span>
          {" / "}
          {minUnits}
          {" "}
          {t("minUnits", { count: minUnits })}
        </span>
      </div>
      <Progress
        value={percentage}
        aria-label={`${percentage}% funded`}
        className={isFunded ? "[&>div]:bg-green-500" : ""}
      />
      {maxUnits && (
        <p className="text-xs text-muted-foreground">
          {t("maxUnits", { count: maxUnits })}
        </p>
      )}
    </div>
  );
}
