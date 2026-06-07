import { getPageUrl } from "@cms/utils/url";
import {
  DEFAULT_SITE_LANGUAGE,
  DEFAULT_LANGUAGE_URL_PREFIX,
} from "@cms/constants/languages";
import { ResolvePageLinkUrlOptions } from "./link-types";

/**
 * Synchronously resolves the canonical public URL for an internal CMS page link
 * using the provided pageLinkMap and central getPageUrl generator.
 *
 * Returns null if:
 * - pageLinkMap is missing or empty
 * - pageId is invalid or not found in pageLinkMap
 * - target locale is not an active language for the page
 */
export function resolvePageLinkUrl({
  pageId,
  locale,
  pageLinkMap,
  defaultLanguage = DEFAULT_SITE_LANGUAGE,
  urlPrefixMode = DEFAULT_LANGUAGE_URL_PREFIX,
}: ResolvePageLinkUrlOptions): string | null {
  if (!pageLinkMap || pageId === undefined || pageId === null || pageId === "") {
    return null;
  }

  const numericId = Number(pageId);
  const page =
    pageLinkMap[pageId] ||
    pageLinkMap[String(pageId)] ||
    (!isNaN(numericId) ? pageLinkMap[numericId] : undefined);

  if (!page) {
    return null;
  }

  const targetLocale = (locale || defaultLanguage).toLowerCase();
  const pageActiveLanguages = Array.isArray(page.active_languages)
    ? (page.active_languages as string[]).map((l) => l.toLowerCase())
    : [defaultLanguage.toLowerCase()];

  // Only resolve if target locale is active for this specific page
  if (
    pageActiveLanguages.length > 0 &&
    !pageActiveLanguages.includes(targetLocale)
  ) {
    return null;
  }

  return getPageUrl({
    page,
    locale: targetLocale,
    defaultLanguage,
    urlPrefixMode,
  });
}
