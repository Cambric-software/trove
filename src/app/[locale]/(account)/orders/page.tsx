import { getTranslations } from "next-intl/server";
import type { Metadata } from "next";
import { EmptyState } from "@/components/ui/empty-state";
import { ShoppingBag } from "lucide-react";

interface Props { params: Promise<{ locale: string }> }

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "nav" });
  return { title: t("orders") };
}

export default async function OrdersPage({ params }: Props) {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "orders" });
  const tn = await getTranslations({ locale, namespace: "nav" });

  return (
    <div className="container max-w-3xl py-8 space-y-6">
      <h1 className="text-2xl font-bold">{tn("orders")}</h1>
      {/* Phase 5 wires real order data here */}
      <EmptyState
        icon={ShoppingBag}
        title={t("noOrders")}
        description={t("noOrdersDescription")}
        action={{ label: t("startShopping"), href: "/browse" }}
      />
    </div>
  );
}
