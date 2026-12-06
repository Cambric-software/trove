/**
 * Content Security Policy builder.
 *
 * NEXT_PUBLIC_CDN_IMAGE_HOST is interpolated into img-src.
 * When empty, img-src falls back to 'self' and Supabase Storage only.
 *
 * A per-request nonce can be passed to restrict inline scripts.
 * In static headers (next.config.ts) nonce is undefined — inline scripts
 * are allowed there as a fallback. The proxy should generate a nonce
 * per request and set the header dynamically for pages that need it.
 */

export interface CspOptions {
  cdnImageHost?: string | undefined;
  nonce?: string | undefined;
}

export function buildCsp({ cdnImageHost, nonce }: CspOptions): string {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";

  // img-src: always allow self and data URIs; optionally CDN and Supabase
  const imgSources = ["'self'", "data:", "blob:"];
  if (supabaseUrl) imgSources.push(supabaseUrl);
  if (cdnImageHost && cdnImageHost.trim()) {
    imgSources.push(cdnImageHost.trim());
  }

  // script-src: nonce if provided, otherwise unsafe-inline as fallback
  const scriptSrc = nonce
    ? `'self' 'nonce-${nonce}'`
    : "'self' 'unsafe-inline'";

  const directives: Record<string, string> = {
    "default-src": "'self'",
    "script-src": scriptSrc,
    "style-src": "'self' 'unsafe-inline' https://fonts.googleapis.com",
    "font-src":
      "'self' https://fonts.gstatic.com data:",
    "img-src": imgSources.join(" "),
    "connect-src": [
      "'self'",
      supabaseUrl,
      "https://vitals.vercel-insights.com",
      process.env.NEXT_PUBLIC_POSTHOG_HOST ?? "",
      "https://*.sentry.io",
    ]
      .filter(Boolean)
      .join(" "),
    "frame-src": "'none'",
    "object-src": "'none'",
    "base-uri": "'self'",
    "form-action": "'self'",
    "frame-ancestors": "'none'",
    "upgrade-insecure-requests": "",
  };

  return Object.entries(directives)
    .map(([key, value]) => (value ? `${key} ${value}` : key))
    .join("; ");
}
