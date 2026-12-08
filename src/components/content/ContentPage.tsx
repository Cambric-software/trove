import { createAdminClient } from "@/server/db/client";
import { sanitizeHtml } from "@/lib/sanitize";
import { getTranslations } from "next-intl/server";

interface ContentPageProps {
  slug: string;
  locale: string;
  title: string;
}

type ContentRow = { body_ar: string; body_en: string };

/**
 * Fetches and renders a CMS content page by slug.
 * Falls back to translation-file text when the DB is unavailable.
 * All HTML is sanitised before rendering.
 */
export async function ContentPage({ slug, locale, title }: ContentPageProps) {
  const t = await getTranslations({ locale, namespace: "content" });
  const db = createAdminClient();
  let body = "";

  if (db) {
    const { data } = await db
      .from("content_pages")
      .select("body_ar, body_en")
      .eq("slug", slug)
      .eq("status", "published")
      .maybeSingle();

    if (data) {
      const row = data as ContentRow;
      body = locale === "ar" ? row.body_ar : row.body_en;
    }
  }

  // Fall back to translation file when DB is not configured or returns nothing.
  if (!body) {
    const fallbackKey = slug.replace(/-/g, "_") as Parameters<typeof t>[0];
    body = t.has(fallbackKey) ? t(fallbackKey) : t("unavailable");
  }

  return (
    <article className="container max-w-3xl py-12">
      <h1 className="text-3xl font-bold mb-8">{title}</h1>
      <div
        className="prose prose-neutral max-w-none dark:prose-invert"
        // sanitizeHtml strips scripts, event handlers, and javascript: URIs.
        dangerouslySetInnerHTML={{ __html: sanitizeHtml(body) }}
      />
    </article>
  );
}
