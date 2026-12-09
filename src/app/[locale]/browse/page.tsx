import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { getCampaigns } from "@/server/services/campaigns";
import { getCategoriesTree } from "@/server/services/categories";
import { type Locale } from "@/i18n/routing";
import { formatMoney } from "@/lib/money";
import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { EmptyState } from "@/components/ui/empty-state";
import { Search } from "lucide-react";

interface Props {
  params: Promise<{ locale: string }>;
  searchParams: Promise<Record<string, string>>;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "nav" });
  return { title: t("browse") };
}

export const revalidate = 30;

export default async function BrowsePage({ params, searchParams }: Props) {
  const { locale } = await params;
  const sp = await searchParams;
  const typedLocale = locale as Locale;
  const t = await getTranslations({ locale, namespace: "campaign" });
  const tn = await getTranslations({ locale, namespace: "nav" });

  const sort = (sp.sort ?? "newest") as "newest" | "ending_soon" | "price_asc" | "price_desc" | "most_joined";

  const [campaigns, categories] = await Promise.all([
    getCampaigns({ status: ["open", "funded"], sort, limit: 24 }),
    getCategoriesTree(),
  ]);

  const SORTS = [
    { value: "newest",      label: typedLocale === "ar" ? "الأحدث" : "Newest" },
    { value: "ending_soon", label: typedLocale === "ar" ? "ينتهي قريباً" : "Ending soon" },
    { value: "most_joined", label: typedLocale === "ar" ? "الأكثر انضماماً" : "Most joined" },
    { value: "price_asc",   label: typedLocale === "ar" ? "السعر: منخفض إلى مرتفع" : "Price: low to high" },
    { value: "price_desc",  label: typedLocale === "ar" ? "السعر: مرتفع إلى منخفض" : "Price: high to low" },
  ];

  return (
    <div className="container max-w-7xl py-8">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
        <h1 className="text-2xl font-bold">{tn("browse")}</h1>
        {/* Sort selector */}
        <form method="GET" className="flex items-center gap-2">
          <label htmlFor="sort" className="text-sm text-muted-foreground sr-only">
            {typedLocale === "ar" ? "ترتيب" : "Sort"}
          </label>
          <select
            id="sort"
            name="sort"
            defaultValue={sort}
            className="rounded-md border border-input bg-background px-3 py-1.5 text-sm"
          >
            {SORTS.map((s) => (
              <option key={s.value} value={s.value}>{s.label}</option>
            ))}
          </select>
          <button
            type="submit"
            className="rounded-md border border-input bg-background px-3 py-1.5 text-sm hover:bg-muted transition-colors"
          >
            {typedLocale === "ar" ? "تطبيق" : "Apply"}
          </button>
        </form>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-[220px_1fr] gap-6">
        {/* Sidebar: category filter */}
        <aside aria-label={typedLocale === "ar" ? "تصفية حسب الفئة" : "Filter by category"}>
          <nav>
            <p className="text-xs font-medium text-muted-foreground uppercase tracking-wide mb-3">
              {typedLocale === "ar" ? "الفئات" : "Categories"}
            </p>
            <ul className="space-y-1">
              {categories.map((cat) => (
                <li key={cat.id}>
                  <Link
                    href={`/${locale}/c/${cat.slug}`}
                    className="flex items-center gap-2 rounded-md px-2 py-1.5 text-sm text-foreground hover:bg-muted transition-colors"
                  >
                    {cat.icon && <span aria-hidden="true">{cat.icon}</span>}
                    {typedLocale === "ar" ? cat.name_ar : cat.name_en}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
        </aside>

        {/* Campaign grid */}
        <main aria-label={typedLocale === "ar" ? "نتائج التصفح" : "Browse results"}>
          {campaigns.length === 0 ? (
            <EmptyState
              icon={Search}
              title={typedLocale === "ar" ? "لا توجد حملات" : "No campaigns found"}
              description={typedLocale === "ar" ? "جرب فئة أخرى" : "Try a different category"}
            />
          ) : (
            <ul
              className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-4 gap-4"
              aria-label={typedLocale === "ar" ? "قائمة الحملات" : "Campaign list"}
            >
              {campaigns.map((camp) => {
                const name = typedLocale === "ar" ? camp.product.name_ar : camp.product.name_en;
                const pct = Math.min(100, Math.round((camp.paid_units / camp.min_units) * 100));
                return (
                  <li key={camp.id}>
                    <Link
                      href={`/${locale}/p/${camp.slug}`}
                      className="group block rounded-xl border border-border overflow-hidden hover:border-brand/50 transition-colors"
                      aria-label={name}
                    >
                      <div className="aspect-square bg-muted relative overflow-hidden">
                        <div className="absolute inset-0 flex items-center justify-center text-5xl" aria-hidden="true">
                          📦
                        </div>
                      </div>
                      <div className="p-3 space-y-2">
                        <p className="text-sm font-medium line-clamp-2 text-foreground">{name}</p>
                        <p className="text-sm font-bold text-brand">
                          {formatMoney(camp.unit_price_piastres, typedLocale)}
                        </p>
                        <div>
                          <Progress value={pct} aria-label={`${pct}%`} className="h-1.5" />
                          <p className="text-xs text-muted-foreground mt-1">
                            {camp.paid_units} / {camp.min_units}
                          </p>
                        </div>
                        <Badge variant={camp.status === "funded" ? "default" : "outline"} className="text-xs">
                          {t(camp.status as Parameters<typeof t>[0])}
                        </Badge>
                      </div>
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
        </main>
      </div>
    </div>
  );
}
