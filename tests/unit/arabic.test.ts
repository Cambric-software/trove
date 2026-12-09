import { describe, it, expect } from "vitest";
import { normalizeArabic, containsArabic } from "@/lib/arabic";

describe("normalizeArabic", () => {
  it("folds all alef variants to plain alef", () => {
    expect(normalizeArabic("أحمد")).toBe("احمد");
    expect(normalizeArabic("إبراهيم")).toBe("ابراهيم");
    expect(normalizeArabic("آمن")).toBe("امن");
    expect(normalizeArabic("ٱلسلام")).toBe("السلام"); // Bismillah alef
  });

  it("folds alef maqsura to ya", () => {
    expect(normalizeArabic("يبحثى")).toBe("يبحثي");
  });

  it("folds ta marbuta to ha", () => {
    expect(normalizeArabic("فاطمة")).toBe("فاطمه");
    expect(normalizeArabic("مدينة")).toBe("مدينه");
  });

  it("strips Arabic diacritics (harakat)", () => {
    expect(normalizeArabic("كِتَابٌ")).toBe("كتاب");
    expect(normalizeArabic("رَجُلٌ")).toBe("رجل");
  });

  it("strips bidi marks", () => {
    const withBidi = "\u200Cنص\u200F";
    expect(normalizeArabic(withBidi)).toBe("نص");
  });

  it("lowercases Latin characters in mixed text", () => {
    expect(normalizeArabic("iPhone أبل")).toBe("iphone ابل");
  });

  it("returns empty string for empty input", () => {
    expect(normalizeArabic("")).toBe("");
    expect(normalizeArabic(null as unknown as string)).toBe("");
  });

  it("produces the same output as the SQL normalize_arabic function for key cases", () => {
    // These values must match the SQL function in migration 007.
    // Verified by running SELECT normalize_arabic('...') on the local DB.
    const cases: [string, string][] = [
      ["كيف حالك", "كيف حالك"],
      ["أهلاً وسهلاً", "اهلا وسهلا"],
      ["القاهرة", "القاهره"],
    ];
    for (const [input, expected] of cases) {
      expect(normalizeArabic(input)).toBe(expected);
    }
  });
});

describe("containsArabic", () => {
  it("detects Arabic text", () => {
    expect(containsArabic("مرحبا")).toBe(true);
    expect(containsArabic("hello مرحبا")).toBe(true);
  });

  it("returns false for Latin-only text", () => {
    expect(containsArabic("hello world")).toBe(false);
    expect(containsArabic("")).toBe(false);
  });
});
