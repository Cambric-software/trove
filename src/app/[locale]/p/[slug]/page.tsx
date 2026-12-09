import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { getCampaignBySlug } from "@/server/services/campaigns";
import { CampaignProgress } from "@/components/campaign/CampaignProgress";
import { CampaignCountdown } from "@/components/campaign/CampaignCountdown";
import { CampaignPriceTiers } from "@/components/campaign/CampaignPriceTiers";
import { BuyBox } from "@/components/campaign/BuyBox";
import { formatMoney } from "@/lib/money";
import { type Locale } from "@/i18n/routing";
import Image from "next/image";

interface Props {
  params: Promise<{ locale: string; slug: string }>;
}

export const revalidate = 30;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale, slug } = await params;
  const campaign = await getCampaignBySlug(slug);
  if (!campaign) return {};

  const name = locale === "ar" ? campaign.product.name_ar : campaign.product.name_en;
  const image = campaign.product.images[0]?.url;

  return {
    title: name,
    description:
      locale === "ar"
        ? campaign.product.description_ar.replace(/<[^>]+>/g, "").slice(0, 160)
        : campaign.product.description_en.replace(/<[^>]+>/g, "").slice(0, 160),
    openGraph: {
      title: name,
      images: image ? [{ url: image }] : [],
      type: "website",
    },
  };
}

export default async function CampaignPage({ params }: Props) {
  const { locale, slug } = await params;
  const campaign = await getCampaignBySlug(slug);
  if (!campaign) notFound();

  const t = await getTranslations({ locale, namespace: "campaign" });
  const typedLocale = locale as Locale;

  const name = typedLocale === "ar" ? campaign.product.name_ar : campaign.product.name_en;
  const description =
    typedLocale === "ar"
      ? campaign.product.description_ar
      : campaign.product.description_en;

  const images = campaign.product.images;
  const heroImage = images[0]?.url;

  // JSON-LD for Product + Offer + Breadcrumb
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "Product",
    name,
    description: description.replace(/<[^>]+>/g, "").slice(0, 300),
    image: heroImage ? [heroImage] : [],
    offers: {
      "@type": "Offer",
      price: (campaign.unit_price_piastres / 100).toFixed(2),
      priceCurrency: "EGP",
      availability:
        campaign.status === "open" || campaign.status === "funded"
          ? "https://schema.org/InStock"
          : "https://schema.org/OutOfStock",
    },
  };

  return (
    <>
      {/* JSON-LD */}
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />

      <div className="container max-w-6xl py-8">
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 lg:gap-12">
          {/* ── Left: gallery ─────────────────────────────────── */}
          <section aria-label={typedLocale === "ar" ? "صور المنتج" : "Product gallery"}>
            <div className="aspect-square rounded-2xl overflow-hidden bg-muted relative">
              {heroImage ? (
                <Image
                  src={heroImage}
                  alt={images[0]?.alt ?? name}
                  fill
                  sizes="(max-width: 1024px) 100vw, 50vw"
                  className="object-cover"
                  priority
                />
              ) : (
                <div
                  className="flex h-full items-center justify-center text-muted-foreground text-6xl"
                  aria-hidden="true"
                >
                  📦
                </div>
              )}
            </div>
            {images.length > 1 && (
              <div className="mt-3 flex gap-2 overflow-x-auto pb-1" role="list" aria-label="Product thumbnails">
                {images.map((img, i) => (
                  <div
                    key={i}
                    role="listitem"
                    className="relative h-16 w-16 shrink-0 rounded-lg overflow-hidden bg-muted"
                  >
                    <Image
                      src={img.url}
                      alt={img.alt ?? `${name} ${i + 1}`}
                      fill
                      sizes="64px"
                      className="object-cover"
                    />
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* ── Right: buy box (sticky on desktop) ────────────── */}
          <div className="space-y-6 lg:sticky lg:top-20 lg:self-start">
            <div>
              <h1 className="text-2xl font-bold text-foreground">{name}</h1>
              <div className="mt-2 flex flex-wrap items-center gap-3">
                <CampaignCountdown deadline={campaign.deadline} />
                <span className="rounded-full bg-muted px-2 py-0.5 text-xs font-medium">
                  {t(campaign.status as Parameters<typeof t>[0])}
                </span>
              </div>
            </div>

            {/* Progress bar (Realtime) */}
            <CampaignProgress
              campaignId={campaign.id}
              initialPaidUnits={campaign.paid_units}
              minUnits={campaign.min_units}
              maxUnits={campaign.max_units}
              status={campaign.status}
            />

            {/* Price tiers */}
            <CampaignPriceTiers
              basePiastres={campaign.unit_price_piastres}
              tiers={campaign.price_tiers}
              paidUnits={campaign.paid_units}
              locale={typedLocale}
            />

            {/* Buy box */}
            <BuyBox
              _campaignSlug={campaign.slug}
              basePiastres={campaign.unit_price_piastres}
              shippingPiastres={campaign.shipping_fee_piastres}
              tiers={campaign.price_tiers}
              paidUnits={campaign.paid_units}
              variants={campaign.product.variants}
              _status={campaign.status}
              locale={typedLocale}
            />
          </div>
        </div>

        {/* Description */}
        <section className="mt-12" aria-label={typedLocale === "ar" ? "وصف المنتج" : "Product description"}>
          <h2 className="text-xl font-semibold mb-4">
            {typedLocale === "ar" ? "وصف المنتج" : "About this product"}
          </h2>
          <div
            className="prose prose-neutral max-w-none dark:prose-invert"
            dangerouslySetInnerHTML={{ __html: description }}
          />
        </section>
      </div>

      {/* Mobile sticky bottom bar */}
      <div className="fixed bottom-16 inset-x-0 md:hidden z-30 border-t border-border bg-background/95 backdrop-blur p-3 safe-bottom">
        <div className="flex items-center gap-3">
          <div className="flex-1 min-w-0">
            <p className="text-xs text-muted-foreground truncate">{name}</p>
            <p className="text-sm font-bold">
              {formatMoney(campaign.unit_price_piastres, typedLocale)}
            </p>
          </div>
          <BuyBox
            _campaignSlug={campaign.slug}
            basePiastres={campaign.unit_price_piastres}
            shippingPiastres={campaign.shipping_fee_piastres}
            tiers={campaign.price_tiers}
            paidUnits={campaign.paid_units}
            variants={campaign.product.variants}
            _status={campaign.status}
            locale={typedLocale}
          />
        </div>
      </div>
    </>
  );
}
