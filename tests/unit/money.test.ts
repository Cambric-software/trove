import { describe, it, expect } from "vitest";
import {
  formatMoney,
  addMoney,
  subtractMoney,
  subtractMoneyAllowNegative,
  multiplyMoney,
  applyPercentDiscount,
  egpToPiastres,
  piastresToEgp,
} from "@/lib/money";

describe("formatMoney", () => {
  it("formats 100 piastres (1 EGP) in Arabic using runtime Intl output", () => {
    // Expected output is whatever Intl.NumberFormat('ar-EG', ...) produces
    // at runtime — do not hardcode the Arabic numeral string.
    const expected = new Intl.NumberFormat("ar-EG", {
      style: "currency",
      currency: "EGP",
      minimumFractionDigits: 2,
    }).format(1.0);
    expect(formatMoney(100, "ar")).toBe(expected);
  });

  it("formats 100 piastres (1 EGP) in English", () => {
    const expected = new Intl.NumberFormat("en-EG", {
      style: "currency",
      currency: "EGP",
      minimumFractionDigits: 2,
    }).format(1.0);
    expect(formatMoney(100, "en")).toBe(expected);
  });

  it("formats 1000 piastres (10 EGP)", () => {
    const expected = new Intl.NumberFormat("ar-EG", {
      style: "currency",
      currency: "EGP",
      minimumFractionDigits: 2,
    }).format(10.0);
    expect(formatMoney(1000, "ar")).toBe(expected);
  });

  it("formats 0 piastres", () => {
    const expected = new Intl.NumberFormat("ar-EG", {
      style: "currency",
      currency: "EGP",
      minimumFractionDigits: 2,
    }).format(0);
    expect(formatMoney(0, "ar")).toBe(expected);
  });
});

describe("addMoney", () => {
  it("adds two amounts correctly", () => {
    expect(addMoney(100, 200)).toBe(300);
  });

  it("handles zero", () => {
    expect(addMoney(0, 500)).toBe(500);
  });

  it("returns integer (bitwise OR)", () => {
    expect(typeof addMoney(100, 200)).toBe("number");
    expect(Number.isInteger(addMoney(100, 200))).toBe(true);
  });
});

describe("subtractMoney", () => {
  it("subtracts amounts correctly", () => {
    expect(subtractMoney(500, 200)).toBe(300);
  });

  it("returns 0 when result would be negative", () => {
    expect(subtractMoney(100, 200)).toBe(0);
  });

  it("handles equal values", () => {
    expect(subtractMoney(300, 300)).toBe(0);
  });
});

describe("subtractMoneyAllowNegative", () => {
  it("returns negative when b > a", () => {
    expect(subtractMoneyAllowNegative(100, 200)).toBe(-100);
  });
});

describe("multiplyMoney", () => {
  it("multiplies by an integer quantity", () => {
    expect(multiplyMoney(500, 3)).toBe(1500);
  });

  it("rounds fractional results to nearest piastre", () => {
    // 100 piastres * 1.5 = 150 exactly
    expect(multiplyMoney(100, 1.5)).toBe(150);
  });

  it("handles zero quantity", () => {
    expect(multiplyMoney(500, 0)).toBe(0);
  });
});

describe("applyPercentDiscount", () => {
  it("applies 10% discount (1000 basis points)", () => {
    expect(applyPercentDiscount(1000, 1000)).toBe(100);
  });

  it("applies 25% discount", () => {
    expect(applyPercentDiscount(1000, 2500)).toBe(250);
  });

  it("rounds correctly", () => {
    // 100 piastres * 15% = 15 exactly
    expect(applyPercentDiscount(100, 1500)).toBe(15);
  });
});

describe("egpToPiastres", () => {
  it("converts 1 EGP to 100 piastres", () => {
    expect(egpToPiastres(1.0)).toBe(100);
  });

  it("converts 10.5 EGP to 1050 piastres", () => {
    expect(egpToPiastres(10.5)).toBe(1050);
  });
});

describe("piastresToEgp", () => {
  it("converts 100 piastres to 1 EGP", () => {
    expect(piastresToEgp(100)).toBe(1.0);
  });

  it("converts 1050 piastres to 10.5 EGP", () => {
    expect(piastresToEgp(1050)).toBe(10.5);
  });
});
