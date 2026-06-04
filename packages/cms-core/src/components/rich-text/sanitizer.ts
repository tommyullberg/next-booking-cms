import DOMPurify from "isomorphic-dompurify";

/**
 * Explicit allowlist of HTML tags permitted in rich text content.
 * Strictly excludes <h1> (headings start at h2), <script>, <iframe>, <object>, <embed>, <form>, <style>.
 */
export const ALLOWED_RICH_TEXT_TAGS = [
  "h2",
  "h3",
  "h4",
  "p",
  "strong",
  "b",
  "em",
  "i",
  "u",
  "s",
  "strike",
  "ul",
  "ol",
  "li",
  "blockquote",
  "hr",
  "a",
  "br",
  "span",
  "code",
  "pre",
] as const;

/**
 * Explicit allowlist of HTML attributes permitted in rich text content.
 * Includes data- attributes required for stable internal CMS links.
 */
export const ALLOWED_RICH_TEXT_ATTR = [
  "href",
  "target",
  "rel",
  "class",
  "id",
  "title",
  "aria-label",
  // Stable internal CMS link attributes
  "data-cms-link-type",
  "data-page-id",
  "data-page-locale",
] as const;

/**
 * Allowed URL protocol prefixes.
 * Only http, https, mailto, tel, or relative root-based paths (/path) are permitted.
 * Disallows javascript:, data:, vbscript:, file:, and protocol-relative (//...) URLs.
 */
export function isSafeUrl(url?: string | null): boolean {
  if (!url) return false;
  const trimmed = url.trim();

  // Reject protocol-relative URLs (e.g., "//malicious.com")
  if (trimmed.startsWith("//")) {
    return false;
  }

  // Strip control characters and whitespace to catch obfuscated protocols (e.g., "java\tscript:")
  const normalized = trimmed.replace(/[\x00-\x1F\x7F\s]+/g, "").toLowerCase();
  if (
    normalized.startsWith("javascript:") ||
    normalized.startsWith("data:") ||
    normalized.startsWith("vbscript:") ||
    normalized.startsWith("file:")
  ) {
    return false;
  }

  // Allow relative internal paths starting with a single '/'
  if (trimmed.startsWith("/") && !trimmed.startsWith("//")) {
    return true;
  }

  // Allow safe absolute protocols: http:, https:, mailto:, tel:
  const SAFE_PROTOCOLS = ["http:", "https:", "mailto:", "tel:"];
  try {
    const parsed = new URL(trimmed);
    return SAFE_PROTOCOLS.includes(parsed.protocol.toLowerCase());
  } catch {
    // If it didn't parse as an absolute URL, check mailto: / tel: without full URL parser
    const lower = trimmed.toLowerCase();
    if (lower.startsWith("mailto:") || lower.startsWith("tel:")) {
      return true;
    }
    // Relative hash/fragment or query
    if (trimmed.startsWith("#") || trimmed.startsWith("?")) {
      return true;
    }
    return false;
  }
}

/**
 * Sanitizes rich text HTML content using DOMPurify with an explicit allowlist.
 * Ensures unsafe scripts, tags, attributes, and URLs are stripped out safely.
 */
export function sanitizeRichTextHtml(rawHtml?: string | null): string {
  if (!rawHtml) return "";

  const sanitized = DOMPurify.sanitize(rawHtml, {
    ALLOWED_TAGS: [...ALLOWED_RICH_TEXT_TAGS],
    ALLOWED_ATTR: [...ALLOWED_RICH_TEXT_ATTR],
    ALLOW_DATA_ATTR: true, // Needed for data-page-id etc.
    ADD_ATTR: [
      "data-cms-link-type",
      "data-page-id",
      "data-page-locale",
      "target",
      "rel",
    ],
    // Remove unsafe protocols like javascript: or data:
    ALLOWED_URI_REGEXP:
      /^(?:(?:(?:https?|mailto|tel):)|(?:\/[^/\\])|(?:#[^/\\])|(?:\?[^/\\]))/i,
  });

  return typeof sanitized === "string" ? sanitized : "";
}
