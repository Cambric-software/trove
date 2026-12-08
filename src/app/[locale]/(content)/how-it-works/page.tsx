import { getTranslations } from "next-intl/server";
import type { Metadata } from "next";
import { ContentPage } from "@/components/content/ContentPage";

interface Props { params: Promise<{ locale: string }> }

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "nav" });
  return { title: t("howItWorks") };
}

export default async function HowItWorksPage({ params }: Props) {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "nav" });
  return <ContentPage slug="how-it-works" locale={locale} title={t("howItWorks")} />;
}
