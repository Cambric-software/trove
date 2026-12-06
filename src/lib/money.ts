/**
 * Money utilities for Trove.
 *
 * All monetary amounts are stored and computed as integers in piastres (1/100 EGP).
 * Never use floating-point arithmetic for money.
 *
 * Example: 100 piastres = 1.00 EGP
 */

export type Piastres = number;
export type Locale = "ar" | "en";

/**
 * Format a piastres amount as a localised currency string.
 *
 * @param piastres - Amount in piastres (integer)
 * @param locale - Display locale: 'ar' (Arabic-Indic numerals) or 'en'
 * @returns Formatted string, e.g. "١٫٠٠ ج.م" for Arabic
 */
export function formatMoney(piastres: Piastres, locale: Locale): string {
  const egp = piastres / 100;
  const intlLocale = locale === "ar" ? "ar-EG" : "en-EG";

  return new Intl.NumberFormat(intlLocale, {
    style: "currency",
    currency: "EGP",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(egp);
}

/**
 * Add two piastres amounts. Integer arithmetic — no floating point.
 */
export function addMoney(a: Piastres, b: Piastres): Piastres {
  return (a + b) | 0;
}

/**
 * Subtract b from a. Returns 0 if the result would be negative.
 * Use `subtractMoneyAllowNegative` if you need signed results.
 */
export function subtractMoney(a: Piastres, b: Piastres): Piastres {
  const result = a - b;
  return result < 0 ? 0 : result | 0;
}

/**
 * Subtract b from a. Can return negative values (e.g. for balance checks).
 */
export function subtractMoneyAllowNegative(
  a: Piastres,
  b: Piastres
): Piastres {
  return (a - b) | 0;
}

/**
 * Multiply a piastres amount by a scalar quantity.
 * Rounds to the nearest piastre using `Math.round`.
 */
export function multiplyMoney(piastres: Piastres, quantity: number): Piastres {
  return Math.round(piastres * quantity);
}

/**
 * Calculate a percentage discount on a piastres amount.
 * percentBasisPoints is in hundredths of a percent (e.g. 1000 = 10%).
 */
export function applyPercentDiscount(
  piastres: Piastres,
  percentBasisPoints: number
): Piastres {
  return Math.round((piastres * percentBasisPoints) / 10000);
}

/**
 * Convert EGP (decimal) to piastres. Use only for user input parsing.
 * Never use this for calculations — keep everything in piastres.
 */
export function egpToPiastres(egp: number): Piastres {
  return Math.round(egp * 100);
}

/**
 * Convert piastres to EGP decimal. Use only for display purposes.
 */
export function piastresToEgp(piastres: Piastres): number {
  return piastres / 100;
}
