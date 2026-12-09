import type { MetadataRoute } from "next";
import { getCampaigns } from "@/server/services/campaigns";
import { getCategories } from "@/server/services/categories";

const BASE = process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000";
const LOCALES = ["ar", "en"] as const;

function url(path: string) {
  return `${BASE}${path}`;
}

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const entries: MetadataRoute.Sitemap = [];

  // Static locale roots
  for (const locale of LOCALES) {
    entries.push({ url: url(`/${locale}`), changeFrequency: "daily", priority: 1 });
    entries.push({ url: url(`/${locale}/browse`), changeFrequency: "hourly", priority: 0.9 });
    entries.push({ url: url(`/${locale}/search`), changeFrequency: "daily", priority: 0.6 });
    for (const slug of ["about", "how-it-works", "faq", "terms", "privacy", "refund-policy"]) {
      entries.push({ url: url(`/${locale}/${slug}`), changeFrequency: "monthly", priority: 0.4 });
    }
  }

  // Open campaigns
  const campaigns = await getCampaigns({ status: ["open", "funded", "scheduled"], limit: 500 });
  for (const c of campaigns) {
    for (const locale of LOCALES) {
      entries.push({
        url: url(`/${locale}/p/${c.slug}`),
        changeFrequency: "hourly",
        priority: 0.8,
      });
    }
  }

  // Categories
  const categories = await getCategories();
  for (const cat of categories) {
    for (const locale of LOCALES) {
      entries.push({
        url: url(`/${locale}/c/${cat.slug}`),
        changeFrequency: "daily",
        priority: 0.7,
      });
    }
  }

  return entries;
}
