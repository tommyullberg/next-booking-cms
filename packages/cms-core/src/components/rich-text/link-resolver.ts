import { getPageUrl } from "@cms/utils/url";
import {
  DEFAULT_SITE_LANGUAGE,
  DEFAULT_LANGUAGE_URL_PREFIX,
} from "@cms/constants/languages";
import { PageLinkItem, ResolvePageLinkUrlOptions } from "./link-types";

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

export interface ComputeFallbackLinkTextOptions {
  selectedText?: string | null;
  page: PageLinkItem;
  locale?: string | null;
  defaultLanguage?: string;
}

/**
 * Computes the recommended link text according to agreed fallback order:
 * 1. User's highlighted selection (if present and non-empty).
 * 2. Localized page link_description for the target locale.
 * 3. Localized page page_title for the target locale.
 * 4. Base page link_description.
 * 5. Base page page_title.
 *
 * Does not assume Swedish is the default language.
 */
export function computeFallbackLinkText({
  selectedText,
  page,
  locale,
  defaultLanguage = DEFAULT_SITE_LANGUAGE,
}: ComputeFallbackLinkTextOptions): string {
  if (selectedText && selectedText.trim()) {
    return selectedText.trim();
  }

  const targetLocale = (locale || defaultLanguage).toLowerCase();
  const baseLanguage = (defaultLanguage || DEFAULT_SITE_LANGUAGE).toLowerCase();

  // If target locale is not the base language, check page translations first
  if (targetLocale !== baseLanguage && page.translations) {
    const trans = page.translations.find(
      (t) => t.locale.toLowerCase() === targetLocale
    );
    if (trans) {
      if (trans.link_description && trans.link_description.trim()) {
        return trans.link_description.trim();
      }
      if (trans.page_title && trans.page_title.trim()) {
        return trans.page_title.trim();
      }
    }
  }

  // Base page properties
  if (page.link_description && page.link_description.trim()) {
    return page.link_description.trim();
  }

  return page.page_title || "";
}
