/**
 * Arabic text normalisation for search.
 *
 * Mirrors the SQL `normalize_arabic()` function in migration 007.
 * Applied client-side to search queries before sending to the server.
 *
 * Rules:
 * - Alef variants (أ إ آ ٱ) → plain alef (ا)
 * - Alef maqsura (ى) → ya (ي)
 * - Ta marbuta (ة) → ha (ه)
 * - Harakat / diacritics (U+064B–U+065F) stripped
 * - Bidi marks stripped
 * - Lowercased
 */
export function normalizeArabic(text: string): string {
  if (!text) return "";
  return text
    .replace(/[أإآٱ]/g, "ا")
    .replace(/ى/g, "ي")
    .replace(/ة/g, "ه")
    .replace(/[\u064B-\u065F]/g, "")
    .replace(/[\u200C\u200E\u200F]/g, "")
    .toLowerCase()
    .trim();
}

/** True when the string contains Arabic characters. */
export function containsArabic(text: string): boolean {
  return /[\u0600-\u06FF]/.test(text);
}
