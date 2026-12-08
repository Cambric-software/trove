import { getTranslations } from "next-intl/server";
import type { Metadata } from "next";
import { createAdminClient } from "@/server/db/client";

interface Props { params: Promise<{ locale: string }> }

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "nav" });
  return { title: t("about") };
}

export default async function AboutPage({ params }: Props) {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "nav" });

  const db = createAdminClient();
  let bodyHtml = "";

  if (db) {
    const { data } = await db
      .from("content_pages")
      .select("body_ar, body_en")
      .eq("slug", "about")
      .eq("status", "published")
      .single();

    if (data) {
      bodyHtml = locale === "ar" ? (data as { body_ar: string }).body_ar : (data as { body_en: string }).body_en;
    }
  }

  // Fallback when DB not configured
  if (!bodyHtml) {
    bodyHtml = locale === "ar"
      ? "<p>Trove يجمع المشترين معاً لطلب المنتجات مباشرة من المصنع بسعر أفضل.</p>"
      : "<p>Trove brings buyers together to order directly from the factory at a better price.</p>";
  }

  return (
    <article className="container max-w-3xl py-12">
      <h1 className="text-3xl font-bold mb-8">{t("about")}</h1>
      <div
        className="prose prose-neutral max-w-none dark:prose-invert"
        dangerouslySetInnerHTML={{ __html: bodyHtml }}
      />
    </article>
  );
}
