import path from "node:path";
import type { NextConfig } from "next";
import createNextIntlPlugin from "next-intl/plugin";
import { buildCsp } from "./src/lib/csp";

const withNextIntl = createNextIntlPlugin("./src/i18n/request.ts");

const nextConfig: NextConfig = {
  // cacheComponents is NOT enabled — we use unstable_cache for settings/flags
  // because use cache entries are build-scoped and would reset on every deploy.
  // Root the Turbopack build at this directory so stray package-lock.json
  // files in parent directories are ignored.
  turbopack: {
    root: path.resolve(),
  },
  outputFileTracingRoot: path.resolve(),
  images: {
    formats: ["image/avif", "image/webp"],
    domains: [],
  },
  async headers() {
    const csp = buildCsp({
      cdnImageHost: process.env.NEXT_PUBLIC_CDN_IMAGE_HOST,
      // Per-request nonce is applied in src/proxy.ts for inline scripts.
      // The static header here omits unsafe-inline entirely for scripts.
      nonce: undefined,
    });

    return [
      {
        source: "/(.*)",
        headers: [
          {
            key: "Content-Security-Policy",
            value: csp,
          },
          {
            key: "X-Frame-Options",
            value: "DENY",
          },
          {
            key: "X-Content-Type-Options",
            value: "nosniff",
          },
          {
            key: "Referrer-Policy",
            value: "strict-origin-when-cross-origin",
          },
          {
            key: "Permissions-Policy",
            value: "camera=(), microphone=(), geolocation=()",
          },
          {
            key: "Strict-Transport-Security",
            value: "max-age=63072000; includeSubDomains; preload",
          },
        ],
      },
    ];
  },
};

export default withNextIntl(nextConfig);
