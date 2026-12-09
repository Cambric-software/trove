import { unstable_cache } from "next/cache";
import { createAdminClient } from "@/server/db/client";
import { sanitizeHtml } from "@/lib/sanitize";

export type CampaignStatus =
  | "draft" | "scheduled" | "open" | "funded" | "closed"
  | "in_production" | "shipped_to_us" | "fulfilling" | "completed"
  | "failed" | "cancelled";

export type PriceTier = {
  id: string;
  min_units: number;
  unit_price_piastres: number;
};

export type ProductVariant = {
  id: string;
  attributes: Record<string, string>;
  sku: string;
  price_override_piastres: number | null;
  is_active: boolean;
};

export type Campaign = {
  id: string;
  slug: string;
  status: CampaignStatus;
  unit_price_piastres: number;
  shipping_fee_piastres: number;
  min_units: number;
  max_units: number | null;
  start_at: string | null;
  deadline: string | null;
  paid_units: number;
  tiers_settled: boolean;
  product: {
    id: string;
    name_ar: string;
    name_en: string;
    description_ar: string;
    description_en: string;
    images: { url: string; alt: string }[];
    category_id: string;
    variants: ProductVariant[];
  };
  price_tiers: PriceTier[];
};

type CampaignsFilter = {
  categorySlug?: string;
  status?: CampaignStatus[];
  sort?: "ending_soon" | "almost_funded" | "newest" | "price_asc" | "price_desc" | "most_joined";
  limit?: number;
  offset?: number;
  search?: string;
};

// ─── getCampaignBySlug ────────────────────────────────────────────────────────

export async function getCampaignBySlug(slug: string): Promise<Campaign | null> {
  const db = createAdminClient();
  if (!db) return DEMO_CAMPAIGNS.find((c) => c.slug === slug) ?? null;

  const { data } = await db
    .from("campaigns")
    .select(`
      id, slug, status, unit_price_piastres, shipping_fee_piastres,
      min_units, max_units, start_at, deadline, paid_units, tiers_settled,
      products (
        id, name_ar, name_en, description_ar, description_en, images, category_id,
        product_variants (id, attributes, sku, price_override_piastres, is_active)
      ),
      campaign_price_tiers (id, min_units, unit_price_piastres)
    `)
    .eq("slug", slug)
    .in("status", ["scheduled", "open", "funded", "closed",
                   "in_production", "shipped_to_us", "fulfilling", "completed"])
    .single();

  if (!data) return null;
  return shapeCampaign(data);
}

// ─── getCampaigns ─────────────────────────────────────────────────────────────

export async function getCampaigns(filters: CampaignsFilter = {}): Promise<Campaign[]> {
  const db = createAdminClient();
  if (!db) return DEMO_CAMPAIGNS.slice(0, filters.limit ?? 20);

  let query = db
    .from("campaigns")
    .select(`
      id, slug, status, unit_price_piastres, shipping_fee_piastres,
      min_units, max_units, start_at, deadline, paid_units, tiers_settled,
      products (
        id, name_ar, name_en, description_ar, description_en, images, category_id,
        product_variants (id, attributes, sku, price_override_piastres, is_active)
      ),
      campaign_price_tiers (id, min_units, unit_price_piastres)
    `)
    .in("status", filters.status ?? ["open", "funded"]);

  if (filters.search) {
    query = query.textSearch("search_vector", filters.search, { type: "websearch" });
  }

  switch (filters.sort) {
    case "ending_soon":
      query = query.order("deadline", { ascending: true }); break;
    case "price_asc":
      query = query.order("unit_price_piastres", { ascending: true }); break;
    case "price_desc":
      query = query.order("unit_price_piastres", { ascending: false }); break;
    case "most_joined":
      query = query.order("paid_units", { ascending: false }); break;
    case "newest":
    default:
      query = query.order("created_at", { ascending: false });
  }

  if (filters.offset) query = query.range(filters.offset, filters.offset + (filters.limit ?? 20) - 1);
  else query = query.limit(filters.limit ?? 20);

  const { data } = await query;
  return (data ?? []).map(shapeCampaign);
}

// ─── Cached wrapper for browse page ─────────────────────────────────────────

export const getCampaignsCached = unstable_cache(
  (filters: CampaignsFilter) => getCampaigns(filters),
  ["campaigns-browse"],
  { tags: ["campaigns"], revalidate: 30 },
);

// ─── Shape raw DB row into typed Campaign ────────────────────────────────────

type RawCampaign = Record<string, unknown>;

function shapeCampaign(raw: RawCampaign): Campaign {
  const products = raw.products as RawCampaign ?? {};
  const variants = (products.product_variants as ProductVariant[]) ?? [];
  const tiers = (raw.campaign_price_tiers as PriceTier[]) ?? [];

  return {
    id: raw.id as string,
    slug: raw.slug as string,
    status: raw.status as CampaignStatus,
    unit_price_piastres: Number(raw.unit_price_piastres),
    shipping_fee_piastres: Number(raw.shipping_fee_piastres),
    min_units: Number(raw.min_units),
    max_units: raw.max_units != null ? Number(raw.max_units) : null,
    start_at: raw.start_at as string | null,
    deadline: raw.deadline as string | null,
    paid_units: Number(raw.paid_units),
    tiers_settled: Boolean(raw.tiers_settled),
    product: {
      id: products.id as string,
      name_ar: products.name_ar as string,
      name_en: products.name_en as string,
      description_ar: sanitizeHtml((products.description_ar as string) ?? ""),
      description_en: sanitizeHtml((products.description_en as string) ?? ""),
      images: (products.images as { url: string; alt: string }[]) ?? [],
      category_id: products.category_id as string,
      variants: variants.filter((v) => v.is_active),
    },
    price_tiers: tiers.sort((a, b) => a.min_units - b.min_units),
  };
}

// ─── Demo data ───────────────────────────────────────────────────────────────

const DEMO_CAMPAIGNS: Campaign[] = [
  {
    id: "40000000-0000-4000-8000-000000000003",
    slug: "summer-linen-pants-2025",
    status: "open",
    unit_price_piastres: 37900,
    shipping_fee_piastres: 3500,
    min_units: 10,
    max_units: 80,
    start_at: new Date(Date.now() - 3 * 86400000).toISOString(),
    deadline: new Date(Date.now() + 11 * 86400000).toISOString(),
    paid_units: 6,
    tiers_settled: false,
    product: {
      id: "30000000-0000-4000-8000-000000000003",
      name_ar: "بنطلون كتان صيفي",
      name_en: "Summer Linen Pants",
      description_ar: "<p>بنطلون خفيف للصيف من الكتان الطبيعي</p>",
      description_en: "<p>Lightweight natural linen summer pants</p>",
      images: [],
      category_id: "20000000-0000-4000-8000-000000000001",
      variants: [
        { id: "31000000-0000-4000-8000-000000000001", attributes: { size: "m", color: "black" }, sku: "PCT-M-BLK", price_override_piastres: null, is_active: true },
        { id: "31000000-0000-4000-8000-000000000002", attributes: { size: "l", color: "black" }, sku: "PCT-L-BLK", price_override_piastres: null, is_active: true },
      ],
    },
    price_tiers: [
      { id: "t1", min_units: 20, unit_price_piastres: 34900 },
      { id: "t2", min_units: 40, unit_price_piastres: 31900 },
    ],
  },
];
