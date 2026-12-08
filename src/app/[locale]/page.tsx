import { getTranslations } from "next-intl/server";
import type { Metadata } from "next";
import { type Locale } from "@/i18n/routing";
import { getHomepageSections } from "@/server/services/homepage";
import { HomepageSection } from "@/components/homepage/HomepageSection";

interface HomePageProps { params: Promise<{ locale: string }> }

export async function generateMetadata({ params }: HomePageProps): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "home" });
  return { title: t("title"), description: t("description") };
}

export const revalidate = 60; // ISR: re-render at most once per 60 s

export default async function HomePage({ params }: HomePageProps) {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "home" });

  // Load sections from the database (empty array in demo mode).
  const sections = await getHomepageSections();

  // If no sections are configured, fall back to a static hero + how-it-works.
  if (sections.length === 0) {
    return <StaticFallbackHomepage locale={locale as Locale} t={t} />;
  }

  return (
    <div>
      {sections.map((section) => (
        <HomepageSection
          key={section.id}
          section={section}
          locale={locale as Locale}
        />
      ))}
    </div>
  );
}

// ─── Static fallback (used in demo mode / no DB) ─────────────────────────────

type TranslationFn = (key: string) => string;

function StaticFallbackHomepage({
  locale,
  t,
}: {
  locale: Locale;
  t: TranslationFn;
}) {
  return (
    <div>
      <section
        className="relative flex min-h-[55vh] flex-col items-center justify-center gap-6 bg-gradient-to-b from-brand/10 to-transparent px-4 py-20 text-center"
        aria-label={t("heroTitle")}
      >
        <h1 className="text-4xl font-bold tracking-tight text-foreground sm:text-5xl md:text-6xl">
          {t("heroTitle")}
        </h1>
        <p className="max-w-2xl text-lg text-muted-foreground">
          {t("heroSubtitle")}
        </p>
        <div className="flex flex-wrap gap-3 justify-center">
          <a
            href={`/${locale}/browse`}
            className="inline-flex items-center rounded-lg bg-brand px-6 py-3 text-sm font-semibold text-white shadow hover:bg-brand/90 transition-colors"
          >
            {t("step1")}
          </a>
          <a
            href={`/${locale}/how-it-works`}
            className="inline-flex items-center rounded-lg border border-border px-6 py-3 text-sm font-semibold text-foreground hover:bg-muted transition-colors"
          >
            {t("howItWorksTitle")}
          </a>
        </div>
      </section>

      <section className="border-y border-border bg-muted/40 py-4" aria-label="Trust">
        <ul className="container flex flex-wrap justify-center gap-6 text-sm text-muted-foreground">
          {(locale === "ar"
            ? ["🔒 دفع آمن", "↩️ استرداد تلقائي", "🏭 من المصنع مباشرة"]
            : ["🔒 Secure payment", "↩️ Automatic refund", "🏭 Direct from factory"]
          ).map((item) => (
            <li key={item}>{item}</li>
          ))}
        </ul>
      </section>

      <section className="container py-16" aria-labelledby="how-it-works-heading">
        <h2 id="how-it-works-heading" className="text-2xl font-bold text-center mb-10">
          {t("howItWorksTitle")}
        </h2>
        <ol className="grid grid-cols-2 md:grid-cols-4 gap-6">
          {(["step1", "step2", "step3", "step4"] as const).map((key, i) => (
            <li key={key} className="flex flex-col items-center gap-3 text-center">
              <span
                className="flex h-10 w-10 items-center justify-center rounded-full bg-brand/10 text-brand font-bold text-sm"
                aria-hidden="true"
              >
                {i + 1}
              </span>
              <p className="text-sm text-foreground font-medium">{t(key)}</p>
            </li>
          ))}
        </ol>
      </section>
    </div>
  );
}
