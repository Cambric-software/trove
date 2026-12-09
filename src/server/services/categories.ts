import { unstable_cache } from "next/cache";
import { createAdminClient } from "@/server/db/client";

export type Category = {
  id: string;
  parent_id: string | null;
  name_ar: string;
  name_en: string;
  slug: string;
  icon: string | null;
  image_url: string | null;
  sort_order: number;
  children?: Category[];
};

type CategoryAttribute = {
  attribute_id: string;
  is_filterable: boolean;
  sort_order: number;
  attribute_definitions: {
    id: string;
    key: string;
    name_ar: string;
    name_en: string;
    type: string;
    attribute_options: {
      id: string;
      value: string;
      label_ar: string;
      label_en: string;
      color_hex: string | null;
      sort_order: number;
    }[];
  };
};

export type CategoryWithAttributes = Category & {
  attributes: CategoryAttribute[];
};

// ─── Fetch flat list and assemble tree ──────────────────────────────────────

async function fetchCategories(): Promise<Category[]> {
  const db = createAdminClient();
  if (!db) return DEMO_CATEGORIES;

  const { data } = await db
    .from("categories")
    .select("id, parent_id, name_ar, name_en, slug, icon, image_url, sort_order")
    .eq("is_active", true)
    .order("sort_order");

  return (data as Category[]) ?? DEMO_CATEGORIES;
}

export const getCategories = unstable_cache(
  fetchCategories,
  ["categories"],
  { tags: ["categories"], revalidate: 120 },
);

export async function getCategoriesTree(): Promise<Category[]> {
  const flat = await getCategories();
  return buildTree(flat);
}

function buildTree(flat: Category[]): Category[] {
  const map = new Map<string, Category>(flat.map((c) => [c.id, { ...c, children: [] }]));
  const roots: Category[] = [];
  for (const node of map.values()) {
    if (node.parent_id && map.has(node.parent_id)) {
      map.get(node.parent_id)!.children!.push(node);
    } else {
      roots.push(node);
    }
  }
  return roots;
}

// ─── Single category by slug ─────────────────────────────────────────────────

export async function getCategoryBySlug(
  slug: string,
): Promise<CategoryWithAttributes | null> {
  const db = createAdminClient();
  if (!db) return DEMO_CATEGORIES.find((c) => c.slug === slug) as CategoryWithAttributes ?? null;

  const { data } = await db
    .from("categories")
    .select(`
      id, parent_id, name_ar, name_en, slug, icon, image_url, sort_order,
      category_attributes (
        attribute_id, is_filterable, sort_order,
        attribute_definitions (
          id, key, name_ar, name_en, type,
          attribute_options (id, value, label_ar, label_en, color_hex, sort_order)
        )
      )
    `)
    .eq("slug", slug)
    .eq("is_active", true)
    .single();

  if (!data) return null;
  const row = data as unknown as CategoryWithAttributes & { category_attributes: CategoryAttribute[] };
  return { ...row, attributes: row.category_attributes ?? [] };
}

// ─── Demo data (used when DB not configured) ─────────────────────────────────

const DEMO_CATEGORIES: Category[] = [
  { id: "20000000-0000-4000-8000-000000000001", parent_id: null, name_ar: "ملابس", name_en: "Apparel", slug: "apparel", icon: "👕", image_url: null, sort_order: 0 },
  { id: "20000000-0000-4000-8000-000000000002", parent_id: null, name_ar: "إلكترونيات", name_en: "Electronics", slug: "electronics", icon: "📱", image_url: null, sort_order: 1 },
  { id: "20000000-0000-4000-8000-000000000003", parent_id: null, name_ar: "المنزل", name_en: "Home", slug: "home", icon: "🏠", image_url: null, sort_order: 2 },
];
