import { getTranslations } from "next-intl/server";
import type { Metadata } from "next";

interface HomePageProps { params: Promise<{ locale: string }> }

export async function generateMetadata({ params }: HomePageProps): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "home" });
  return { title: t("title"), description: t("description") };
}

export default async function HomePage({ params }: HomePageProps) {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "home" });

  return (
    <div>
      {/* Hero section — Phase 4 replaces this with dynamic homepage sections */}
      <section
        className="relative flex min-h-[60vh] flex-col items-center justify-center gap-6 bg-gradient-to-b from-brand/10 to-transparent px-4 py-20 text-center"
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

      {/* How it works strip */}
      <section className="container py-16" aria-labelledby="how-it-works-heading">
        <h2 id="how-it-works-heading" className="text-2xl font-bold text-center mb-10">
          {t("howItWorksTitle")}
        </h2>
        <ol className="grid grid-cols-2 md:grid-cols-4 gap-6" aria-label={t("howItWorksTitle")}>
          {(["step1", "step2", "step3", "step4"] as const).map((key, i) => (
            <li key={key} className="flex flex-col items-center gap-3 text-center">
              <span className="flex h-10 w-10 items-center justify-center rounded-full bg-brand/10 text-brand font-bold text-sm" aria-hidden="true">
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
