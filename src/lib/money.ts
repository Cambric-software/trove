/**
 * Integer money utilities (piastres).
 * Never uses floating-point arithmetic for money.
 * 1 EGP = 100 piastres.
 */

export function addMoney(a: number, b: number): number {
  return Math.trunc(a) + Math.trunc(b);
}

export function subtractMoney(a: number, b: number): number {
  return Math.trunc(a) - Math.trunc(b);
}

/** Multiply piastres by a whole-number quantity. */
export function multiplyMoney(piastres: number, quantity: number): number {
  return Math.trunc(piastres) * Math.trunc(quantity);
}

/**
 * Format piastres as a localised currency string.
 * Uses Intl.NumberFormat so the output matches the Node.js ICU data
 * on whatever platform/version runs the code.
 */
export function formatMoney(piastres: number, locale: string): string {
  const egpLocale = locale === "ar" ? "ar-EG" : "en-EG";
  return new Intl.NumberFormat(egpLocale, {
    style: "currency",
    currency: "EGP",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(piastres / 100);
}

/** Returns the best (lowest) tier price given current paid_units. */
export function bestTierPrice(
  basePiastres: number,
  tiers: { min_units: number; unit_price_piastres: number }[],
  paidUnits: number,
): number {
  const reached = tiers.filter((t) => t.min_units <= paidUnits);
  if (reached.length === 0) return basePiastres;
  return Math.min(...reached.map((t) => t.unit_price_piastres));
}
