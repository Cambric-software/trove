import { createAdminClient } from "@/server/db/client";
import { normalizeArabic } from "@/lib/arabic";

export type SearchResult = {
  id: string;
  slug: string;
  name_ar: string;
  name_en: string;
  status: string;
  unit_price_piastres: number;
  paid_units: number;
  min_units: number;
  deadline: string | null;
  image_url: string | null;
};

export type AutocompleteResult = {
  slug: string;
  name_ar: string;
  name_en: string;
  status: string;
};

export async function searchCampaigns(
  query: string,
  locale: string,
  limit = 20,
): Promise<SearchResult[]> {
  const db = createAdminClient();
  if (!db) return [];

  const normalized = normalizeArabic(query);
  const tsQuery = normalized
    .split(/\s+/)
    .filter(Boolean)
    .map((w) => `${w}:*`)
    .join(" & ");

  if (!tsQuery) return [];

  const { data } = await db
    .from("campaigns")
    .select(`
      id, slug, unit_price_piastres, paid_units, min_units, deadline, status,
      products (name_ar, name_en, images)
    `)
    .textSearch("search_vector", tsQuery, { type: "plain" })
    .in("status", ["open", "funded"])
    .order("paid_units", { ascending: false })
    .limit(limit);

  if (!data) return [];

  return data.map((row: Record<string, unknown>) => {
    const p = row.products as Record<string, unknown>;
    const images = (p?.images as { url: string }[]) ?? [];
    return {
      id: row.id as string,
      slug: row.slug as string,
      name_ar: p?.name_ar as string,
      name_en: p?.name_en as string,
      status: row.status as string,
      unit_price_piastres: Number(row.unit_price_piastres),
      paid_units: Number(row.paid_units),
      min_units: Number(row.min_units),
      deadline: row.deadline as string | null,
      image_url: images[0]?.url ?? null,
    };
  });
}

export async function autocomplete(
  query: string,
  limit = 6,
): Promise<AutocompleteResult[]> {
  if (!query || query.trim().length < 2) return [];
  const db = createAdminClient();
  if (!db) return [];

  const normalized = normalizeArabic(query.trim());
  const tsQuery = `${normalized}:*`;

  const { data } = await db
    .from("campaigns")
    .select("slug, status, products (name_ar, name_en)")
    .textSearch("search_vector", tsQuery, { type: "plain" })
    .in("status", ["open", "funded"])
    .limit(limit);

  if (!data) return [];
  return data.map((row: Record<string, unknown>) => {
    const p = row.products as Record<string, unknown>;
    return {
      slug: row.slug as string,
      name_ar: p?.name_ar as string,
      name_en: p?.name_en as string,
      status: row.status as string,
    };
  });
}

export async function logSearchQuery(
  query: string,
  locale: string,
  resultsCount: number,
  profileId?: string,
): Promise<void> {
  const db = createAdminClient();
  if (!db) return;
  await db.from("search_queries").insert({
    query,
    locale,
    results_count: resultsCount,
    profile_id: profileId ?? null,
  });
}
