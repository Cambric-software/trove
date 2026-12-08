import { createAdminClient } from "@/server/db/client";

interface ContentPageProps {
  slug: string;
  locale: string;
  title: string;
  fallbackAr?: string;
  fallbackEn?: string;
}

/** Fetches and renders a CMS content page by slug. */
export async function ContentPage({
  slug, locale, title, fallbackAr, fallbackEn,
}: ContentPageProps) {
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
      body = locale === "ar"
        ? (data as { body_ar: string }).body_ar
        : (data as { body_en: string }).body_en;
    }
  }

  if (!body) {
    body = locale === "ar"
      ? (fallbackAr ?? "<p>المحتوى غير متاح حالياً.</p>")
      : (fallbackEn ?? "<p>Content not available yet.</p>");
  }

  return (
    <article className="container max-w-3xl py-12">
      <h1 className="text-3xl font-bold mb-8">{title}</h1>
      <div
        className="prose prose-neutral max-w-none dark:prose-invert"
        dangerouslySetInnerHTML={{ __html: body }}
      />
    </article>
  );
}
