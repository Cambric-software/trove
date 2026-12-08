/**
 * Site settings service.
 *
 * Settings are stored in public.site_settings (key-value with JSON values).
 * Reads are wrapped in unstable_cache with a 60 s TTL backstop and the tag
 * 'site-settings'. Admin writes call revalidateTag('site-settings').
 *
 * This is intentionally NOT using `use cache` â€” that directive keys entries
 * to the build ID and would reset all settings on every deploy.
 */
import { unstable_cache, revalidateTag } from "next/cache";
import { createAdminClient } from "@/server/db/client";

type SettingValue = string | number | boolean | object | null;

type SiteSettingsRow = {
  key: string;
  value: string;        // stored as JSON text
  type: string;
};

/** Fetch all settings as a typed map. */
const fetchAllSettings = async (): Promise<Record<string, SettingValue>> => {
  const db = createAdminClient();
  if (!db) return getDefaults();

  const { data, error } = await db
    .from("site_settings")
    .select("key, value, type");

  if (error || !data) return getDefaults();

  const result: Record<string, SettingValue> = {};
  for (const row of data as SiteSettingsRow[]) {
    try {
      result[row.key] = JSON.parse(row.value);
    } catch {
      result[row.key] = row.value;
    }
  }
  return result;
};

const getCachedSettings = unstable_cache(
  fetchAllSettings,
  ["site-settings"],
  { tags: ["site-settings"], revalidate: 60 },
);

/** Get a single setting value. Falls back to the hardcoded default if
 *  Supabase is not configured or the key is missing. */
export async function getSetting<T extends SettingValue>(
  key: string,
  fallback?: T,
): Promise<T> {
  const all = await getCachedSettings();
  const val = all[key];
  if (val === undefined) return (fallback ?? (DEFAULTS[key] as T)) as T;
  return val as T;
}

/** Invalidate the settings cache after an admin write. */
export function invalidateSettingsCache(): void {
  revalidateTag("site-settings", { expire: 0 });
}

/** Hard-coded defaults matching the seed data in 021_settings.sql */
const DEFAULTS: Record<string, SettingValue> = {
  default_min_units: 10,
  default_campaign_duration_days: 14,
  order_expiry_minutes: 30,
  max_units_per_customer: 5,
  default_shipping_fee_piastres: 3500,
  currency: "EGP",
  enabled_languages: ["ar", "en"],
  enabled_payment_methods: ["card", "wallet"],
  maintenance_mode: false,
  return_window_days: 14,
  contact_email: "",
  whatsapp_number: "",
  social_links: { instagram: "", facebook: "", tiktok: "" },
  free_shipping_threshold_piastres: null,
};

function getDefaults(): Record<string, SettingValue> {
  return { ...DEFAULTS };
}

