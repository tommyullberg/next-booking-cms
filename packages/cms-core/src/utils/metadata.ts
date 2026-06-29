import type { Metadata } from "next";
import { DEFAULT_SITE_LANGUAGE } from "@cms/constants/languages";
import type { CmsSettingsData } from "@cms/types/settings";

/**
 * Appends a site-wide title suffix to a page title while avoiding duplicates
 * or awkward repetition when the page title already matches the site brand.
 */
export function formatPageTitleWithSuffix(
  baseTitle: string,
  titleSuffix?: string | null
): string {
  const cleanBase = (baseTitle || "").trim();
  if (!cleanBase) {
    return "";
  }
  const rawSuffix = typeof titleSuffix === "string" ? titleSuffix : "";
  const trimmedSuffix = rawSuffix.trim();
  if (!trimmedSuffix) {
    return cleanBase;
  }

  const lowerBase = cleanBase.toLowerCase();
  if (lowerBase.endsWith(trimmedSuffix.toLowerCase())) {
    return cleanBase;
  }

  const bareBrand = trimmedSuffix.replace(/^[\s|\-–—·•:]+/, "").trim();
  if (bareBrand && lowerBase === bareBrand.toLowerCase()) {
    return cleanBase;
  }

  return `${cleanBase}${rawSuffix}`;
}

export interface BuildCmsPageMetadataInput {
  page?: {
    page_title?: string | null;
    meta_title?: string | null;
    meta_description?: string | null;
    current_locale?: string | null;
    language_context?: {
      defaultLanguage?: string | null;
      currentLocale?: string | null;
    } | null;
    translations?: Array<{
      locale?: string | null;
      page_title?: string | null;
      meta_title?: string | null;
      meta_description?: string | null;
    }> | null;
  } | null;
  settings?: Partial<CmsSettingsData> | null;
  fallbackTitle: string;
  fallbackDescription?: string;
}

/**
 * Builds Next.js Metadata (<title>, <meta name="description">, OpenGraph)
 * for any public CMS page, honoring localized translations and site titleSuffix.
 */
export function buildCmsPageMetadata(
  input: BuildCmsPageMetadataInput
): Metadata {
  const { page, settings, fallbackTitle, fallbackDescription } = input;

  const defaultLanguage = (
    page?.language_context?.defaultLanguage ||
    settings?.defaultLanguage ||
    DEFAULT_SITE_LANGUAGE
  )
    .trim()
    .toLowerCase();
  const currentLocale = (
    page?.current_locale ||
    page?.language_context?.currentLocale ||
    defaultLanguage
  )
    .trim()
    .toLowerCase();

  const translation =
    currentLocale !== defaultLanguage && Array.isArray(page?.translations)
      ? page.translations.find(
          (t) => (t?.locale || "").trim().toLowerCase() === currentLocale
        )
      : undefined;

  const baseTitle =
    (translation?.meta_title || "").trim() ||
    (translation?.page_title || "").trim() ||
    (page?.meta_title || "").trim() ||
    (page?.page_title || "").trim() ||
    fallbackTitle.trim();

  const description =
    (translation?.meta_description || "").trim() ||
    (page?.meta_description || "").trim() ||
    (fallbackDescription || "").trim() ||
    undefined;

  const title =
    formatPageTitleWithSuffix(baseTitle, settings?.titleSuffix) ||
    fallbackTitle;

  return {
    title,
    ...(description ? { description } : {}),
    openGraph: {
      title,
      ...(description ? { description } : {}),
    },
  };
}
