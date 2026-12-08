/**
 * Server-side HTML sanitiser for admin-authored rich text.
 *
 * Strips script tags, style tags, inline event handlers, and
 * javascript: URIs. Suitable for content that admins write themselves.
 * Phase 9 may add DOMPurify (browser environment) for extra hardening.
 */
export function sanitizeHtml(raw: string): string {
  if (!raw) return "";
  return raw
    .replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, "")
    .replace(/<style\b[^<]*(?:(?!<\/style>)<[^<]*)*<\/style>/gi, "")
    .replace(/\s+on\w+\s*=\s*(['"])[^'"]*\1/gi, "")
    .replace(/\s+on\w+\s*=\s*[^\s>]+/gi, "")
    .replace(/href\s*=\s*(['"])\s*javascript:[^'"]*\1/gi, 'href="#"')
    .replace(/src\s*=\s*(['"])\s*javascript:[^'"]*\1/gi, 'src="#"');
}
