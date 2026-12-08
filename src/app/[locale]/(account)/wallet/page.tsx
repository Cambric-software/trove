import { getTranslations } from "next-intl/server";
import type { Metadata } from "next";

interface Props { params: Promise<{ locale: string }> }

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "account" });
  return { title: t("wallet") };
}

export default async function WalletPage({ params }: Props) {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "account" });

  return (
    <div className="container max-w-2xl py-8 space-y-6">
      <h1 className="text-2xl font-bold">{t("wallet")}</h1>
      <div className="rounded-xl border border-border p-6 bg-surface-raised">
        <p className="text-sm text-muted-foreground">{t("walletBalance")}</p>
        <p className="text-4xl font-bold mt-1">0 {locale === "ar" ? "ج.م" : "EGP"}</p>
      </div>
      <p className="text-sm text-muted-foreground">{t("walletDescription")}</p>
    </div>
  );
}
