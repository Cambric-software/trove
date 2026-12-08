import { createAdminClient } from "@/server/db/client";
import { type SectionConfig } from "@/components/homepage/HomepageSection";

/**
 * Fetches active, in-schedule homepage sections ordered by sort_order.
 * Returns an empty array in demo mode (no Supabase configured).
 */
export async function getHomepageSections(): Promise<SectionConfig[]> {
  const db = createAdminClient();
  if (!db) return [];

  const now = new Date().toISOString();

  const { data, error } = await db
    .from("homepage_sections")
    .select("id, section_type, title_ar, title_en, config, sort_order")
    .eq("is_active", true)
    .or(`visible_from.is.null,visible_from.lte.${now}`)
    .or(`visible_until.is.null,visible_until.gte.${now}`)
    .order("sort_order", { ascending: true });

  if (error || !data) return [];
  return data as SectionConfig[];
}

