import { type Locale } from "@/i18n/routing";
import { Skeleton } from "@/components/ui/skeleton";

export interface SectionConfig {
  id: string;
  section_type: string;
  title_ar: string | null;
  title_en: string | null;
  config: Record<string, unknown>;
  sort_order: number;
}

interface HomepageSectionProps {
  section: SectionConfig;
  locale: Locale;
}

/** Renders one homepage section by type. Live campaign data is wired in Phase 4.
 *  Each type has a fully-formed placeholder so the layout is correct now. */
export function HomepageSection({ section, locale }: HomepageSectionProps) {
  const title = locale === "ar" ? section.title_ar : section.title_en;

  switch (section.section_type) {
    case "hero_banner":
      return <HeroBanner title={title} config={section.config} />;
    case "trust_strip":
      return <TrustStrip locale={locale} />;
    case "campaign_carousel":
    case "almost_funded":
    case "ending_soon":
    case "trending":
    case "new_arrivals":
      return <CampaignCarouselPlaceholder title={title} type={section.section_type} />;
    case "category_grid":
      return <CategoryGridPlaceholder title={title} />;
    case "editorial_banner":
      return <EditorialBannerPlaceholder title={title} config={section.config} />;
    case "faq_teaser":
      return <FaqTeaserPlaceholder title={title} locale={locale} />;
    default:
      return null;
  }
}

// ─── Individual section components ───────────────────────────────────────────

function HeroBanner({ title, config }: { title: string | null; config: Record<string, unknown> }) {
  const cta = config.cta_slug as string | undefined;
  return (
    <section
      className="relative flex min-h-[55vh] flex-col items-center justify-center gap-6 bg-gradient-to-b from-brand/10 to-transparent px-4 py-20 text-center"
      aria-label={title ?? "Hero"}
    >
      {title && (
        <h1 className="text-4xl font-bold tracking-tight text-foreground sm:text-5xl md:text-6xl">
          {title}
        </h1>
      )}
      {cta && (
        <a
          href={`/p/${cta}`}
          className="inline-flex items-center rounded-lg bg-brand px-6 py-3 text-sm font-semibold text-white shadow hover:bg-brand/90 transition-colors"
        >
          {/* CTA label from config or generic */}
          {(config.cta_label as string | undefined) ?? (title ?? "Shop Now")}
        </a>
      )}
    </section>
  );
}

function TrustStrip({ locale }: { locale: Locale }) {
  const items =
    locale === "ar"
      ? [
          { icon: "🔒", text: "دفع آمن" },
          { icon: "↩️", text: "استرداد تلقائي إذا لم تكتمل الحملة" },
          { icon: "🏭", text: "مباشرة من المصنع" },
          { icon: "✅", text: "جودة مضمونة" },
        ]
      : [
          { icon: "🔒", text: "Secure payment" },
          { icon: "↩️", text: "Automatic refund if goal isn't met" },
          { icon: "🏭", text: "Direct from factory" },
          { icon: "✅", text: "Quality guaranteed" },
        ];

  return (
    <section className="border-y border-border bg-muted/40 py-4" aria-label="Trust indicators">
      <ul className="container flex flex-wrap justify-center gap-6 text-sm text-muted-foreground">
        {items.map(({ icon, text }) => (
          <li key={text} className="flex items-center gap-2">
            <span aria-hidden="true">{icon}</span>
            <span>{text}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}

function CampaignCarouselPlaceholder({ title, type }: { title: string | null; type: string }) {
  return (
    <section className="container py-10" aria-label={title ?? type}>
      {title && <h2 className="text-xl font-bold mb-6">{title}</h2>}
      {/* Phase 4 replaces these skeletons with real CampaignCard components */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4" aria-label="Loading campaigns">
        {Array.from({ length: 4 }).map((_, i) => (
          <div key={i} className="space-y-2">
            <Skeleton className="h-48 w-full rounded-lg" />
            <Skeleton className="h-4 w-3/4" />
            <Skeleton className="h-3 w-1/2" />
            <Skeleton className="h-2 w-full rounded" />
          </div>
        ))}
      </div>
    </section>
  );
}

function CategoryGridPlaceholder({ title }: { title: string | null }) {
  return (
    <section className="container py-10" aria-label={title ?? "Categories"}>
      {title && <h2 className="text-xl font-bold mb-6">{title}</h2>}
      <div className="grid grid-cols-3 sm:grid-cols-4 lg:grid-cols-6 gap-4">
        {Array.from({ length: 6 }).map((_, i) => (
          <div key={i} className="flex flex-col items-center gap-2">
            <Skeleton className="h-16 w-16 rounded-full" />
            <Skeleton className="h-3 w-14" />
          </div>
        ))}
      </div>
    </section>
  );
}

function EditorialBannerPlaceholder({ title, config }: { title: string | null; config: Record<string, unknown> }) {
  return (
    <section
      className="container py-10"
      aria-label={title ?? "Editorial"}
    >
      <div className="rounded-2xl bg-gradient-to-r from-brand/20 to-brand/5 p-8 flex items-center justify-between gap-6">
        <div>
          {title && <h2 className="text-xl font-bold mb-2">{title}</h2>}
          {typeof config.subtitle === "string" && config.subtitle && (
            <p className="text-muted-foreground text-sm">{config.subtitle}</p>
          )}
        </div>
        <Skeleton className="h-24 w-24 rounded-xl shrink-0" />
      </div>
    </section>
  );
}

function FaqTeaserPlaceholder({ title, locale }: { title: string | null; locale: Locale }) {
  const link = `/${locale}/faq`;
  return (
    <section className="container py-10 text-center" aria-label={title ?? "FAQ"}>
      {title && <h2 className="text-xl font-bold mb-4">{title}</h2>}
      <a href={link} className="text-brand hover:underline text-sm">
        {locale === "ar" ? "عرض كل الأسئلة الشائعة ←" : "View all FAQs →"}
      </a>
    </section>
  );
}
