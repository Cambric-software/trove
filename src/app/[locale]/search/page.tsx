import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { searchCampaigns, logSearchQuery } from "@/server/services/search";
import { type Locale } from "@/i18n/routing";
import { formatMoney } from "@/lib/money";
import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui/empty-state";
import { Search } from "lucide-react";

interface Props {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ q?: string }>;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "nav" });
  return { title: t("search") };
}

export default async function SearchPage({ params, searchParams }: Props) {
  const { locale } = await params;
  const { q } = await searchParams;
  const typedLocale = locale as Locale;
  const t = await getTranslations({ locale, namespace: "campaign" });
  const tn = await getTranslations({ locale, namespace: "nav" });

  const query = q?.trim() ?? "";
  const results = query ? await searchCampaigns(query, locale) : [];

  if (query) {
    // Fire-and-forget log (don't block render)
    logSearchQuery(query, locale, results.length).catch(() => {});
  }

  return (
    <div className="container max-w-4xl py-8">
      <h1 className="text-2xl font-bold mb-6">{tn("search")}</h1>

      {/* Search input */}
      <form method="GET" className="mb-8">
        <div className="relative">
          <Search
            className="absolute start-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground"
            aria-hidden="true"
          />
          <input
            name="q"
            defaultValue={query}
            placeholder={
              typedLocale === "ar" ? "ابحث عن منتج..." : "Search for a product..."
            }
            autoFocus
            className="flex h-11 w-full rounded-lg border border-input bg-background ps-10 pe-4 py-2 text-sm ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            aria-label={tn("search")}
          />
        </div>
      </form>

      {/* Results */}
      {query && results.length === 0 && (
        <EmptyState
          icon={Search}
          title={typedLocale === "ar" ? "لا توجد نتائج" : "No results found"}
          description={
            typedLocale === "ar"
              ? `لم نجد نتائج لـ "${query}"`
              : `No results for "${query}"`
          }
          action={{ label: typedLocale === "ar" ? "تصفح الكل" : "Browse all", href: `/${locale}/browse` }}
        />
      )}

      {results.length > 0 && (
        <>
          <p className="text-sm text-muted-foreground mb-4" aria-live="polite">
            {results.length} {typedLocale === "ar" ? "نتيجة" : "results"}
          </p>
          <ul className="space-y-3" aria-label="Search results">
            {results.map((r) => {
              const name = typedLocale === "ar" ? r.name_ar : r.name_en;
              return (
                <li key={r.id}>
                  <Link
                    href={`/${locale}/p/${r.slug}`}
                    className="flex items-center gap-4 rounded-xl border border-border p-3 hover:border-brand/50 transition-colors"
                    aria-label={name}
                  >
                    <div className="h-14 w-14 rounded-lg bg-muted shrink-0 flex items-center justify-center text-2xl" aria-hidden="true">
                      📦
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="font-medium text-sm text-foreground truncate">{name}</p>
                      <p className="text-sm text-brand font-bold">
                        {formatMoney(r.unit_price_piastres, typedLocale)}
                      </p>
                    </div>
                    <Badge variant="outline" className="text-xs shrink-0">
                      {t(r.status as Parameters<typeof t>[0])}
                    </Badge>
                  </Link>
                </li>
              );
            })}
          </ul>
        </>
      )}
    </div>
  );
}
