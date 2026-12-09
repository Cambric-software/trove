import { describe, it, expect } from "vitest";
import { addMoney, subtractMoney, multiplyMoney, formatMoney, bestTierPrice } from "@/lib/money";

describe("addMoney", () => {
  it("adds two amounts", () => expect(addMoney(100, 50)).toBe(150));
  it("handles zero", () => expect(addMoney(0, 500)).toBe(500));
  it("truncates fractional input", () => expect(addMoney(100.9, 50.1)).toBe(150));
});

describe("subtractMoney", () => {
  it("subtracts two amounts", () => expect(subtractMoney(500, 200)).toBe(300));
  it("can produce negative results", () => expect(subtractMoney(100, 300)).toBe(-200));
});

describe("multiplyMoney", () => {
  it("multiplies by a quantity", () => expect(multiplyMoney(37900, 3)).toBe(113700));
  it("truncates quantity fraction", () => expect(multiplyMoney(10000, 2.9)).toBe(20000));
});

describe("formatMoney", () => {
  it("matches Intl.NumberFormat output for Arabic locale", () => {
    const expected = new Intl.NumberFormat("ar-EG", {
      style: "currency", currency: "EGP",
      minimumFractionDigits: 2, maximumFractionDigits: 2,
    }).format(1.00);
    expect(formatMoney(100, "ar")).toBe(expected);
  });

  it("matches Intl.NumberFormat output for English locale", () => {
    const expected = new Intl.NumberFormat("en-EG", {
      style: "currency", currency: "EGP",
      minimumFractionDigits: 2, maximumFractionDigits: 2,
    }).format(379.00);
    expect(formatMoney(37900, "en")).toBe(expected);
  });

  it("formats zero correctly", () => {
    const formatted = formatMoney(0, "en");
    expect(formatted).toContain("0");
  });
});

describe("bestTierPrice", () => {
  const tiers = [
    { min_units: 20, unit_price_piastres: 34900 },
    { min_units: 40, unit_price_piastres: 31900 },
  ];

  it("returns base price when no tier reached", () => {
    expect(bestTierPrice(37900, tiers, 5)).toBe(37900);
    expect(bestTierPrice(37900, tiers, 19)).toBe(37900);
  });

  it("returns tier price when minimum is met", () => {
    expect(bestTierPrice(37900, tiers, 20)).toBe(34900);
    expect(bestTierPrice(37900, tiers, 25)).toBe(34900);
  });

  it("returns better tier when higher minimum is met", () => {
    expect(bestTierPrice(37900, tiers, 40)).toBe(31900);
    expect(bestTierPrice(37900, tiers, 100)).toBe(31900);
  });

  it("returns base price when tiers array is empty", () => {
    expect(bestTierPrice(37900, [], 50)).toBe(37900);
  });
});
