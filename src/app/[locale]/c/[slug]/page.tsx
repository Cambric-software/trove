import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { getCategoryBySlug } from "@/server/services/categories";
import { getCampaigns } from "@/server/services/campaigns";
import { type Locale } from "@/i18n/routing";
import { formatMoney } from "@/lib/money";
import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { EmptyState } from "@/components/ui/empty-state";
import { Search } from "lucide-react";

interface Props {
  params: Promise<{ locale: string; slug: string }>;
  searchParams: Promise<Record<string, string>>;
}

export const revalidate = 120;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale, slug } = await params;
  const cat = await getCategoryBySlug(slug);
  if (!cat) return {};
  const name = locale === "ar" ? cat.name_ar : cat.name_en;
  return { title: name };
}

export default async function CategoryPage({ params, searchParams }: Props) {
  const { locale, slug } = await params;
  const sp = await searchParams;
  const typedLocale = locale as Locale;

  const category = await getCategoryBySlug(slug);
  if (!category) notFound();

  const t = await getTranslations({ locale, namespace: "campaign" });
  const sort = (sp.sort ?? "newest") as "newest" | "ending_soon" | "price_asc" | "price_desc" | "most_joined";

  // Filter campaigns by category via product join (Supabase's PostgREST doesn't
  // support nested foreign-key filters directly, so we filter client-side for now;
  // Phase 8 adds a view or computed column for this).
  const allCampaigns = await getCampaigns({ status: ["open", "funded"], sort, limit: 48 });
  const campaigns = allCampaigns.filter((c) => c.product.category_id === category.id);

  const name = typedLocale === "ar" ? category.name_ar : category.name_en;

  return (
    <div className="container max-w-7xl py-8">
      <h1 className="text-2xl font-bold mb-6">{name}</h1>

      {campaigns.length === 0 ? (
        <EmptyState
          icon={Search}
          title={typedLocale === "ar" ? "لا توجد حملات في هذه الفئة" : "No campaigns in this category"}
          action={{ label: typedLocale === "ar" ? "تصفح الكل" : "Browse all", href: `/${locale}/browse` }}
        />
      ) : (
        <ul
          className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-4 gap-4"
          aria-label={name}
        >
          {campaigns.map((camp) => {
            const cname = typedLocale === "ar" ? camp.product.name_ar : camp.product.name_en;
            const pct = Math.min(100, Math.round((camp.paid_units / camp.min_units) * 100));
            return (
              <li key={camp.id}>
                <Link
                  href={`/${locale}/p/${camp.slug}`}
                  className="group block rounded-xl border border-border overflow-hidden hover:border-brand/50 transition-colors"
                  aria-label={cname}
                >
                  <div className="aspect-square bg-muted flex items-center justify-center text-5xl" aria-hidden="true">
                    📦
                  </div>
                  <div className="p-3 space-y-2">
                    <p className="text-sm font-medium line-clamp-2">{cname}</p>
                    <p className="text-sm font-bold text-brand">
                      {formatMoney(camp.unit_price_piastres, typedLocale)}
                    </p>
                    <Progress value={pct} className="h-1.5" aria-label={`${pct}%`} />
                    <Badge variant="outline" className="text-xs">
                      {t(camp.status as Parameters<typeof t>[0])}
                    </Badge>
                  </div>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
