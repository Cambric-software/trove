import { getTranslations } from "next-intl/server";
import type { Metadata } from "next";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";

interface Props { params: Promise<{ locale: string }> }

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "account" });
  return { title: t("notifications") };
}

export default async function NotificationsPage({ params }: Props) {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "account" });
  const tn = await getTranslations({ locale, namespace: "notifications" });

  const prefs = [
    { key: "order_paid",        label: tn("orderPaid") },
    { key: "campaign_funded",   label: tn("campaignFunded") },
    { key: "campaign_failed",   label: tn("campaignFailed") },
    { key: "campaign_ending",   label: tn("campaignEnding") },
    { key: "refund_issued",     label: tn("refundIssued") },
  ];

  return (
    <div className="container max-w-2xl py-8 space-y-6">
      <h1 className="text-2xl font-bold">{t("notifications")}</h1>
      <div className="rounded-xl border border-border divide-y divide-border">
        {prefs.map(({ key, label }) => (
          <div key={key} className="flex items-center justify-between gap-4 px-4 py-4">
            <Label htmlFor={`notif-${key}`} className="cursor-pointer">{label}</Label>
            <Switch
              id={`notif-${key}`}
              defaultChecked
              aria-label={label}
            />
          </div>
        ))}
      </div>
      <p className="text-xs text-muted-foreground">{tn("saveNote")}</p>
    </div>
  );
}
