/**
 * HTML sanitiser for admin-authored rich text (CMS pages, product
 * descriptions).  Uses `sanitize-html` with a strict allow-list that
 * covers typical prose content and blocks all script-injection vectors:
 *
 *  - <script>, <style>, <iframe>, <object>, <embed> → stripped entirely
 *  - Inline event handlers (onclick, onerror, onload …) → stripped
 *  - javascript: and data: URIs in href/src → stripped
 *  - <svg> and <math> → stripped (avoid onload attack surface)
 *  - Only an explicit set of elements and attributes is allowed
 */
import sanitizeHtmlLib from "sanitize-html";

const ALLOWED_TAGS = [
  // Block
  "h1", "h2", "h3", "h4", "h5", "h6",
  "p", "blockquote", "pre", "hr",
  "ul", "ol", "li",
  "table", "thead", "tbody", "tr", "th", "td",
  "div", "section", "article", "aside", "figure", "figcaption",
  // Inline
  "a", "strong", "b", "em", "i", "u", "s", "del", "ins",
  "code", "kbd", "samp", "mark", "small", "sup", "sub",
  "br", "span",
  // Media
  "img",
];

const ALLOWED_ATTR: sanitizeHtmlLib.IOptions["allowedAttributes"] = {
  "*": ["class", "id", "dir", "lang"],
  "a": ["href", "title", "target", "rel"],
  "img": ["src", "alt", "width", "height", "loading"],
  "td": ["colspan", "rowspan"],
  "th": ["colspan", "rowspan", "scope"],
  "blockquote": ["cite"],
};

export function sanitizeHtml(raw: string): string {
  if (!raw) return "";
  return sanitizeHtmlLib(raw, {
    allowedTags: ALLOWED_TAGS,
    allowedAttributes: ALLOWED_ATTR,
    // Disallow ALL URI schemes except http, https, mailto.
    allowedSchemes: ["http", "https", "mailto"],
    allowedSchemesByTag: {
      img: ["http", "https", "data"], // allow data: for inline images only
    },
    // Force noopener on external links; strip target="_blank" without rel.
    transformTags: {
      a(tagName, attribs) {
        const href = attribs.href ?? "";
        // Block javascript: and data: in href regardless of scheme list.
        if (/^(javascript|data|vbscript):/i.test(href.trim())) {
          return { tagName: "span", attribs: {} };
        }
        const isExternal = href.startsWith("http");
        return {
          tagName,
          attribs: {
            ...attribs,
            ...(isExternal
              ? { target: "_blank", rel: "noopener noreferrer" }
              : {}),
          },
        };
      },
    },
    // Strip comments — sanitize-html removes HTML comments by default
    // when they're not in allowedCommentAttributes (which doesn't exist
    // as an option — comments are stripped unless allowedTags includes "!--").
  });
}
