import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { buildCsp } from "@/lib/csp";

describe("buildCsp", () => {
  const originalEnv = process.env;

  beforeEach(() => {
    process.env = { ...originalEnv };
  });

  afterEach(() => {
    process.env = originalEnv;
  });

  it("includes NEXT_PUBLIC_CDN_IMAGE_HOST in img-src when set", () => {
    const cdnHost = "https://cdn.example.com";
    const csp = buildCsp({ cdnImageHost: cdnHost });
    expect(csp).toContain(cdnHost);
    // Verify it's in the img-src directive specifically
    const imgSrc = csp
      .split(";")
      .find((d) => d.trim().startsWith("img-src"));
    expect(imgSrc).toBeDefined();
    expect(imgSrc).toContain(cdnHost);
  });

  it("falls back to 'self' when NEXT_PUBLIC_CDN_IMAGE_HOST is empty", () => {
    const csp = buildCsp({ cdnImageHost: "" });
    const imgSrc = csp
      .split(";")
      .find((d) => d.trim().startsWith("img-src"));
    expect(imgSrc).toBeDefined();
    expect(imgSrc).toContain("'self'");
    // Should not contain an empty string as a source
    expect(imgSrc?.trim()).not.toMatch(/img-src\s+$/);
  });

  it("falls back to 'self' when NEXT_PUBLIC_CDN_IMAGE_HOST is undefined", () => {
    const csp = buildCsp({ cdnImageHost: undefined });
    const imgSrc = csp
      .split(";")
      .find((d) => d.trim().startsWith("img-src"));
    expect(imgSrc).toBeDefined();
    expect(imgSrc).toContain("'self'");
  });

  it("includes nonce in script-src when provided", () => {
    const nonce = "abc123def456";
    const csp = buildCsp({ nonce });
    expect(csp).toContain(`'nonce-${nonce}'`);
    const scriptSrc = csp
      .split(";")
      .find((d) => d.trim().startsWith("script-src"));
    expect(scriptSrc).toContain(`'nonce-${nonce}'`);
  });

  it("uses unsafe-inline in script-src when no nonce provided", () => {
    const csp = buildCsp({});
    const scriptSrc = csp
      .split(";")
      .find((d) => d.trim().startsWith("script-src"));
    expect(scriptSrc).toContain("'unsafe-inline'");
  });

  it("includes all required security directives", () => {
    const csp = buildCsp({});
    expect(csp).toContain("default-src");
    expect(csp).toContain("script-src");
    expect(csp).toContain("style-src");
    expect(csp).toContain("img-src");
    expect(csp).toContain("frame-src");
    expect(csp).toContain("object-src");
    expect(csp).toContain("base-uri");
    expect(csp).toContain("form-action");
    expect(csp).toContain("frame-ancestors");
  });

  it("sets frame-src and frame-ancestors to none", () => {
    const csp = buildCsp({});
    expect(csp).toContain("frame-src 'none'");
    expect(csp).toContain("frame-ancestors 'none'");
  });
});
