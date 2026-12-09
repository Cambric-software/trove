"use client";

import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";

interface CampaignCountdownProps {
  deadline: string | null;
}

function getRemainingParts(deadline: string | null): {
  days: number; hours: number; minutes: number; seconds: number; expired: boolean;
} {
  if (!deadline) return { days: 0, hours: 0, minutes: 0, seconds: 0, expired: true };
  const diff = Math.max(0, new Date(deadline).getTime() - Date.now());
  const expired = diff === 0;
  const totalSeconds = Math.floor(diff / 1000);
  const days = Math.floor(totalSeconds / 86400);
  const hours = Math.floor((totalSeconds % 86400) / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  return { days, hours, minutes, seconds, expired };
}

export function CampaignCountdown({ deadline }: CampaignCountdownProps) {
  const t = useTranslations("campaign");
  const [parts, setParts] = useState(() => getRemainingParts(deadline));

  useEffect(() => {
    if (parts.expired) return;
    const timer = setInterval(() => {
      setParts(getRemainingParts(deadline));
    }, 1_000);
    return () => clearInterval(timer);
  }, [deadline, parts.expired]);

  if (parts.expired) {
    return (
      <span className="text-sm text-muted-foreground">
        {t("closed")}
      </span>
    );
  }

  const pad = (n: number) => String(n).padStart(2, "0");

  return (
    <div
      className="flex items-center gap-1 text-sm font-mono tabular-nums"
      aria-label={`${t("deadline")}: ${parts.days}d ${parts.hours}h ${parts.minutes}m`}
    >
      <span className="text-xs text-muted-foreground me-1">{t("deadline")}</span>
      {parts.days > 0 && (
        <span className="rounded bg-muted px-1.5 py-0.5 text-xs font-medium">
          {parts.days}d
        </span>
      )}
      <span className="rounded bg-muted px-1.5 py-0.5 text-xs font-medium">
        {pad(parts.hours)}h
      </span>
      <span className="rounded bg-muted px-1.5 py-0.5 text-xs font-medium">
        {pad(parts.minutes)}m
      </span>
      <span className="rounded bg-muted px-1.5 py-0.5 text-xs font-medium">
        {pad(parts.seconds)}s
      </span>
    </div>
  );
}
