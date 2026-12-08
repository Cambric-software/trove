/**
 * Feature flags service.
 *
 * Flags are stored in public.feature_flags. Same caching strategy as
 * settings: unstable_cache with tag 'feature-flags' and 60 s TTL.
 */
import { unstable_cache, revalidateTag } from "next/cache";
import { createAdminClient } from "@/server/db/client";

type FlagRow = {
  key: string;
  is_enabled: boolean;
  rollout_percentage: number;
};

type FlagMap = Record<string, { enabled: boolean; rollout: number }>;

const fetchAllFlags = async (): Promise<FlagMap> => {
  const db = createAdminClient();
  if (!db) return getDefaults();

  const { data, error } = await db
    .from("feature_flags")
    .select("key, is_enabled, rollout_percentage");

  if (error || !data) return getDefaults();

  const result: FlagMap = {};
  for (const row of data as FlagRow[]) {
    result[row.key] = { enabled: row.is_enabled, rollout: row.rollout_percentage };
  }
  return result;
};

const getCachedFlags = unstable_cache(
  fetchAllFlags,
  ["feature-flags"],
  { tags: ["feature-flags"], revalidate: 60 },
);

/**
 * Returns true when the flag is enabled.
 * For percentage rollouts, pass a stable userId to get a deterministic
 * result per user (uses a simple djb2 hash mod 100).
 */
export async function isEnabled(key: string, userId?: string): Promise<boolean> {
  const flags = await getCachedFlags();
  const flag = flags[key];

  if (!flag) return DEFAULTS[key]?.enabled ?? false;
  if (!flag.enabled) return false;
  if (flag.rollout >= 100) return true;
  if (flag.rollout <= 0) return false;

  // Percentage rollout: deterministic per userId.
  if (userId) {
    const hash = djb2(userId + key);
    return (hash % 100) < flag.rollout;
  }
  return false;
}

export function invalidateFlagsCache(): void {
  revalidateTag("feature-flags", { expire: 0 });
}

function djb2(str: string): number {
  let hash = 5381;
  for (let i = 0; i < str.length; i++) {
    hash = ((hash << 5) + hash) ^ str.charCodeAt(i);
    hash = hash >>> 0; // unsigned 32-bit
  }
  return hash;
}

const DEFAULTS: FlagMap = {
  fawry_payments:   { enabled: false, rollout: 0 },
  referral_program: { enabled: true,  rollout: 100 },
  tier_pricing:     { enabled: true,  rollout: 100 },
  wishlist:         { enabled: true,  rollout: 100 },
  reviews:          { enabled: true,  rollout: 100 },
  qa:               { enabled: true,  rollout: 100 },
  meilisearch:      { enabled: false, rollout: 0 },
};

function getDefaults(): FlagMap {
  return { ...DEFAULTS };
}

