import { getTranslations } from "next-intl/server";
import type { Metadata } from "next";
import { ContentPage } from "@/components/content/ContentPage";

interface Props { params: Promise<{ locale: string }> }

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "nav" });
  return { title: t("faq") };
}

export default async function FaqPage({ params }: Props) {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "nav" });
  return <ContentPage slug="faq" locale={locale} title={t("faq")} />;
}
