import { getTranslations } from "next-intl/server";
import type { Metadata } from "next";
import { EmptyState } from "@/components/ui/empty-state";
import { MapPin } from "lucide-react";
import { Button } from "@/components/ui/button";

interface Props { params: Promise<{ locale: string }> }

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "account" });
  return { title: t("addresses") };
}

export default async function AddressesPage({ params }: Props) {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "account" });

  // Phase 5 wires real address data; scaffold is complete.
  const addresses: unknown[] = [];

  return (
    <div className="container max-w-2xl py-8 space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">{t("addresses")}</h1>
        <Button size="sm">{t("addAddress")}</Button>
      </div>

      {addresses.length === 0 ? (
        <EmptyState
          icon={MapPin}
          title={t("noAddresses")}
          description={t("noAddressesDescription")}
          action={{ label: t("addAddress"), href: "#" }}
        />
      ) : (
        <ul className="space-y-3">
          {/* address cards rendered in Phase 5 */}
        </ul>
      )}
    </div>
  );
}
