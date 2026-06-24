import { PageLinkItem, PageLinkMap } from "@cms/components/rich-text/link-types";
import { resolvePageLinkUrl } from "@cms/components/rich-text/link-resolver";
import {
  DEFAULT_LANGUAGE_URL_PREFIX,
  DEFAULT_SITE_LANGUAGE,
} from "@cms/constants/languages";
import { DefaultLanguageUrlPrefix } from "@cms/types/settings";
import { getPageUrl } from "@cms/utils/url";

export interface LocalizeInternalLinksOptions {
  html: string;
  sourceLang: string;
  targetLang: string;
  pageLinkMap: PageLinkMap;
  defaultLanguage?: string;
  urlPrefixMode?: DefaultLanguageUrlPrefix;
}

interface ParsedHtmlAttribute {
  name: string;
  value: string;
}

function normalizePathname(rawPath: string): string {
  const trimmed = rawPath.trim().toLowerCase();
  if (!trimmed || trimmed === "/") {
    return "/";
  }
  return trimmed.replace(/\/+$/, "") || "/";
}

function splitHrefSuffix(href: string): { pathname: string; suffix: string } {
  const match = href.match(/^([^?#]*)([?#].*)?$/);
  return {
    pathname: match?.[1] || "",
    suffix: match?.[2] || "",
  };
}

function escapeAttrValue(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/"/g, "&quot;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

function parseAnchorAttributes(rawAttrs: string): ParsedHtmlAttribute[] {
  const attrs: ParsedHtmlAttribute[] = [];
  const attrRegex =
    /([a-zA-Z_:][a-zA-Z0-9_.:-]*)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g;

  let match: RegExpExecArray | null;
  while ((match = attrRegex.exec(rawAttrs)) !== null) {
    const name = match[1].toLowerCase();
    const value = match[2] ?? match[3] ?? match[4] ?? "";
    attrs.push({ name, value });
  }
  return attrs;
}

function getAttr(
  attrs: ParsedHtmlAttribute[],
  name: string
): ParsedHtmlAttribute | undefined {
  return attrs.find((a) => a.name === name);
}

function setAttr(
  attrs: ParsedHtmlAttribute[],
  name: string,
  value: string
): void {
  const existing = getAttr(attrs, name);
  if (existing) {
    existing.value = value;
  } else {
    attrs.push({ name, value });
  }
}

function serializeAnchorAttributes(attrs: ParsedHtmlAttribute[]): string {
  if (attrs.length === 0) {
    return "";
  }
  return (
    " " +
    attrs
      .map((a) => `${a.name}="${escapeAttrValue(a.value)}"`)
      .join(" ")
  );
}

function buildSourcePathLookup(
  pageLinkMap: PageLinkMap,
  sourceLang: string,
  defaultLanguage: string,
  urlPrefixMode: DefaultLanguageUrlPrefix
): Map<string, PageLinkItem> {
  const lookup = new Map<string, PageLinkItem>();
  const normSource = sourceLang.toLowerCase();
  const seenIds = new Set<number>();

  for (const page of Object.values(pageLinkMap)) {
    if (!page || seenIds.has(page.id)) {
      continue;
    }
    seenIds.add(page.id);

    const activeLangs = Array.isArray(page.active_languages)
      ? page.active_languages.map((l) => l.toLowerCase())
      : [defaultLanguage.toLowerCase()];

    if (activeLangs.length > 0 && !activeLangs.includes(normSource)) {
      continue;
    }

    const prefixModes: DefaultLanguageUrlPrefix[] = [
      urlPrefixMode,
      "with-prefix",
      "without-prefix",
    ];
    for (const mode of prefixModes) {
      const url = getPageUrl({
        page,
        locale: normSource,
        defaultLanguage,
        urlPrefixMode: mode,
      });
      if (url) {
        const normalized = normalizePathname(url);
        if (!lookup.has(normalized)) {
          lookup.set(normalized, page);
        }
      }
    }
  }

  return lookup;
}

/**
 * Rewrites internal CMS links inside translated HTML to point to the matching
 * active page in targetLang when available. Unmatched or external links are
 * preserved untouched.
 */
export function localizeInternalLinksInHtml({
  html,
  sourceLang,
  targetLang,
  pageLinkMap,
  defaultLanguage = DEFAULT_SITE_LANGUAGE,
  urlPrefixMode = DEFAULT_LANGUAGE_URL_PREFIX,
}: LocalizeInternalLinksOptions): string {
  if (!html || !/<a\b/i.test(html)) {
    return html;
  }

  const normSource = sourceLang.trim().toLowerCase();
  const normTarget = targetLang.trim().toLowerCase();
  if (!normSource || !normTarget || normSource === normTarget) {
    return html;
  }

  const entries = Object.keys(pageLinkMap || {});
  if (entries.length === 0) {
    return html;
  }

  const sourcePathLookup = buildSourcePathLookup(
    pageLinkMap,
    normSource,
    defaultLanguage,
    urlPrefixMode
  );

  return html.replace(/<a\b([^>]*)>/gi, (fullMatch, rawAttrs: string) => {
    const attrs = parseAnchorAttributes(rawAttrs);
    const linkTypeAttr = getAttr(attrs, "data-cms-link-type");
    const pageIdAttr = getAttr(attrs, "data-page-id");
    const pageLocaleAttr = getAttr(attrs, "data-page-locale");
    const hrefAttr = getAttr(attrs, "href");

    const isCmsSmartLink =
      linkTypeAttr?.value.toLowerCase() === "page" || Boolean(pageIdAttr?.value);

    // Case A: CMS smart link identified by page ID
    if (isCmsSmartLink && pageIdAttr?.value) {
      const targetUrl = resolvePageLinkUrl({
        pageId: pageIdAttr.value,
        locale: normTarget,
        pageLinkMap,
        defaultLanguage,
        urlPrefixMode,
      });

      if (targetUrl) {
        setAttr(attrs, "data-page-locale", normTarget);
        setAttr(attrs, "href", targetUrl);
        return `<a${serializeAnchorAttributes(attrs)}>`;
      }

      // Target locale is not active for this page: leave locale untouched.
      // Populate missing href from original locale if resolvable so Tiptap keeps the link mark.
      if (!hrefAttr?.value) {
        const fallbackUrl = resolvePageLinkUrl({
          pageId: pageIdAttr.value,
          locale: pageLocaleAttr?.value || normSource,
          pageLinkMap,
          defaultLanguage,
          urlPrefixMode,
        });
        if (fallbackUrl) {
          setAttr(attrs, "href", fallbackUrl);
          return `<a${serializeAnchorAttributes(attrs)}>`;
        }
      }

      return fullMatch;
    }

    // Case B: Plain root-relative internal link (never protocol-relative //)
    const rawHref = hrefAttr?.value?.trim() || "";
    if (!rawHref.startsWith("/") || rawHref.startsWith("//")) {
      // Case C: External, mailto, tel, or fragment links remain untouched
      return fullMatch;
    }

    const { pathname, suffix } = splitHrefSuffix(rawHref);
    const matchedPage = sourcePathLookup.get(normalizePathname(pathname));
    if (!matchedPage) {
      return fullMatch;
    }

    const targetUrl = resolvePageLinkUrl({
      pageId: matchedPage.id,
      locale: normTarget,
      pageLinkMap,
      defaultLanguage,
      urlPrefixMode,
    });
    if (!targetUrl) {
      return fullMatch;
    }

    setAttr(attrs, "href", `${targetUrl}${suffix}`);
    return `<a${serializeAnchorAttributes(attrs)}>`;
  });
}
