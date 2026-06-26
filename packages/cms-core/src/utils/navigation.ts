import {
  DEFAULT_LANGUAGE_URL_PREFIX,
  DEFAULT_SITE_LANGUAGE,
} from "@cms/constants/languages";
import {
  DEFAULT_NAVIGATION_LANGUAGE_SETTINGS,
  DefaultLanguageUrlPrefix,
  NavigationLanguageSettings,
} from "@cms/types/settings";
import type {
  CMSNavigationSection,
  CMSNavigationSectionLink,
  CMSPageData,
} from "@cms/components/fields/types";
import { HOMEPAGE_ID } from "./slug";
import { getPageUrl } from "./url";

export interface NavigationPageTranslation {
  locale: string;
  slug?: string | null;
  page_title?: string | null;
  link_description?: string | null;
}

export interface NavigationPageEntity {
  id: number;
  page_title: string;
  link_description?: string | null;
  slug?: string | null;
  slug_mode?: string | null;
  active_languages?: unknown;
  translations?: NavigationPageTranslation[] | null;
  status: string;
  publication_start?: Date | string | null;
  publication_end?: Date | string | null;
}

export interface NavigationSectionInput {
  id: string;
  name: string;
  translations?: Record<string, unknown> | unknown;
  start_page_id?: number | null;
  is_visible?: boolean;
  menu_items?: Array<Partial<NavigationPageEntity> & { id: number }> | null;
}

export interface BuildLocalizedNavigationOptions {
  sections: NavigationSectionInput[];
  pages: NavigationPageEntity[];
  locale?: string;
  defaultLanguage?: string;
  urlPrefixMode?: DefaultLanguageUrlPrefix;
  siteActiveLanguages?: string[];
  navigationSettings?: NavigationLanguageSettings;
  isAdmin?: boolean;
  isPageVisible?: (page: NavigationPageEntity) => boolean;
}

export interface NavigationUiCopy {
  menuButtonLabel: string;
  mainNavAriaLabel: string;
  mobileMenuAriaLabel: string;
  toggleMenuAriaLabel: string;
  themeLabel: string;
  fallbackLanguageTooltip: (nativeName: string) => string;
}

const NAVIGATION_UI_COPY: Record<string, NavigationUiCopy> = {
  sv: {
    menuButtonLabel: "Meny",
    mainNavAriaLabel: "Huvudnavigering",
    mobileMenuAriaLabel: "Webbplatsens navigering",
    toggleMenuAriaLabel: "Öppna eller stäng navigeringsmeny",
    themeLabel: "Tema",
    fallbackLanguageTooltip: (name) => `Öppnas på ${name}`,
  },
  en: {
    menuButtonLabel: "Menu",
    mainNavAriaLabel: "Main navigation",
    mobileMenuAriaLabel: "Site navigation",
    toggleMenuAriaLabel: "Toggle navigation menu",
    themeLabel: "Theme",
    fallbackLanguageTooltip: (name) => `Opens in ${name}`,
  },
  de: {
    menuButtonLabel: "Menü",
    mainNavAriaLabel: "Hauptnavigation",
    mobileMenuAriaLabel: "Seitennavigation",
    toggleMenuAriaLabel: "Navigationsmenü umschalten",
    themeLabel: "Design",
    fallbackLanguageTooltip: (name) => `Wird auf ${name} geöffnet`,
  },
  fi: {
    menuButtonLabel: "Valikko",
    mainNavAriaLabel: "Päänavigointi",
    mobileMenuAriaLabel: "Sivuston navigointi",
    toggleMenuAriaLabel: "Avaa tai sulje navigaatiovalikko",
    themeLabel: "Teema",
    fallbackLanguageTooltip: (name) => `Avautuu kielellä ${name}`,
  },
  no: {
    menuButtonLabel: "Meny",
    mainNavAriaLabel: "Hovednavigering",
    mobileMenuAriaLabel: "Nettstedets navigering",
    toggleMenuAriaLabel: "Åpne eller lukk navigeringsmeny",
    themeLabel: "Tema",
    fallbackLanguageTooltip: (name) => `Åpnes på ${name}`,
  },
  da: {
    menuButtonLabel: "Menu",
    mainNavAriaLabel: "Hovednavigation",
    mobileMenuAriaLabel: "Webstedets navigation",
    toggleMenuAriaLabel: "Åbn eller luk navigationsmenu",
    themeLabel: "Tema",
    fallbackLanguageTooltip: (name) => `Åbnes på ${name}`,
  },
};

export function getNavigationUiCopy(locale?: string): NavigationUiCopy {
  const norm = (locale || "en").toLowerCase().trim();
  return NAVIGATION_UI_COPY[norm] || NAVIGATION_UI_COPY.en;
}

function normalizeLocales(values?: string[] | null): string[] {
  if (!Array.isArray(values)) return [];
  return Array.from(
    new Set(
      values
        .map((v) => String(v).toLowerCase().trim())
        .filter(Boolean)
    )
  );
}

export function getPageActiveLanguages(
  page: Pick<NavigationPageEntity, "active_languages">,
  siteActiveLanguages: string[],
  defaultLanguage: string
): string[] {
  if (Array.isArray(page.active_languages) && page.active_languages.length > 0) {
    const normalized = normalizeLocales(page.active_languages as string[]);
    if (normalized.length > 0) return normalized;
  }

  const siteNorm = normalizeLocales(siteActiveLanguages);
  return siteNorm.length > 0 ? siteNorm : [defaultLanguage.toLowerCase()];
}

export function isPageAvailableInLocale(
  page: Pick<NavigationPageEntity, "active_languages">,
  locale: string,
  siteActiveLanguages: string[],
  defaultLanguage: string
): boolean {
  const target = locale.toLowerCase().trim();
  const active = getPageActiveLanguages(page, siteActiveLanguages, defaultLanguage);
  return active.includes(target);
}

export function resolvePageFallbackLocale(
  page: Pick<NavigationPageEntity, "active_languages">,
  siteActiveLanguages: string[],
  defaultLanguage: string
): string {
  const def = defaultLanguage.toLowerCase().trim();
  const pageActive = getPageActiveLanguages(page, siteActiveLanguages, def);

  if (pageActive.includes(def)) {
    return def;
  }

  const siteNorm = normalizeLocales(siteActiveLanguages);
  const firstSiteMatch = pageActive.find((loc) => siteNorm.includes(loc));
  if (firstSiteMatch) return firstSiteMatch;

  return pageActive[0] || def;
}

export function getSectionTranslatedName(
  translations: unknown,
  locale: string
): string | null {
  if (!translations || typeof translations !== "object" || Array.isArray(translations)) {
    return null;
  }

  const target = locale.toLowerCase().trim();
  const record = translations as Record<string, unknown>;

  for (const [key, value] of Object.entries(record)) {
    if (key.toLowerCase().trim() === target && typeof value === "string") {
      const trimmed = value.trim();
      if (trimmed.length > 0) return trimmed;
    }
  }

  return null;
}

function normalizeText(value?: string | null): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

export function resolveLocalizedPageLabel(
  page: Pick<NavigationPageEntity, "page_title" | "link_description" | "translations">,
  targetLocale: string,
  defaultLanguage: string,
  menuTitleOverride?: string | null
): string {
  const target = targetLocale.toLowerCase().trim();
  const def = defaultLanguage.toLowerCase().trim();

  if (target !== def && Array.isArray(page.translations)) {
    const trans = page.translations.find(
      (t) => t.locale.toLowerCase().trim() === target
    );
    const transLabel =
      normalizeText(trans?.link_description) || normalizeText(trans?.page_title);
    if (transLabel) return transLabel;
  }

  return (
    normalizeText(menuTitleOverride) ||
    normalizeText(page.link_description) ||
    page.page_title
  );
}

export function resolveLocalizedPageTitle(
  page: Pick<CMSPageData, "page_title" | "translations" | "current_locale" | "language_context">,
  locale?: string
): string {
  const def = (
    page.language_context?.defaultLanguage || DEFAULT_SITE_LANGUAGE
  ).toLowerCase().trim();
  const target = (
    locale ||
    page.language_context?.currentLocale ||
    page.current_locale ||
    def
  ).toLowerCase().trim();

  if (target !== def && Array.isArray(page.translations)) {
    const trans = page.translations.find(
      (t) => t.locale.toLowerCase().trim() === target
    );
    const transTitle = normalizeText(trans?.page_title);
    if (transTitle) return transTitle;
  }

  return page.page_title;
}

export function buildLocalizedNavigationSections(
  options: BuildLocalizedNavigationOptions
): CMSNavigationSection[] {
  const defaultLanguage = (
    options.defaultLanguage || DEFAULT_SITE_LANGUAGE
  ).toLowerCase().trim();
  const requestedLocale = (options.locale || defaultLanguage).toLowerCase().trim();
  const urlPrefixMode = options.urlPrefixMode || DEFAULT_LANGUAGE_URL_PREFIX;
  const siteActiveLanguages = normalizeLocales(options.siteActiveLanguages);
  const effectiveSiteLangs =
    siteActiveLanguages.length > 0 ? siteActiveLanguages : [defaultLanguage];
  const navigationSettings: NavigationLanguageSettings = {
    ...DEFAULT_NAVIGATION_LANGUAGE_SETTINGS,
    ...options.navigationSettings,
  };
  const isAdmin = Boolean(options.isAdmin);
  const isPageVisible = options.isPageVisible || (() => true);

  const pageMap = new Map(options.pages.map((p) => [p.id, p]));
  const result: CMSNavigationSection[] = [];

  for (const s of options.sections) {
    const isRoot = s.start_page_id === HOMEPAGE_ID;
    if (s.is_visible === false && !isRoot) {
      continue;
    }

    const startPage = s.start_page_id != null ? pageMap.get(s.start_page_id) || null : null;

    // Resolve explicitly configured menu items
    const sectionItems: CMSNavigationSectionLink[] = [];
    if (Array.isArray(s.menu_items)) {
      for (const item of s.menu_items) {
        const p = pageMap.get(item.id);
        if (!p) continue;
        if (!isAdmin && !isPageVisible(p)) continue;
        if (p.id === s.start_page_id) continue;

        const hasRequestedLocale = isPageAvailableInLocale(
          p,
          requestedLocale,
          effectiveSiteLangs,
          defaultLanguage
        );

        let effectiveLocale = requestedLocale;
        let fallbackLocale: string | null = null;

        if (!hasRequestedLocale) {
          if (!navigationSettings.showUntranslatedSubpages) {
            continue;
          }
          effectiveLocale = resolvePageFallbackLocale(
            p,
            effectiveSiteLangs,
            defaultLanguage
          );
          fallbackLocale = effectiveLocale !== requestedLocale ? effectiveLocale : null;
        }

        const label = resolveLocalizedPageLabel(
          p,
          effectiveLocale,
          defaultLanguage,
          item.link_description
        );

        const url = getPageUrl({
          page: {
            id: p.id,
            slug: p.slug,
            slug_mode: p.slug_mode,
            translations: p.translations?.map((t) => ({
              locale: t.locale,
              slug: t.slug,
              page_title: t.page_title || undefined,
            })),
          },
          locale: effectiveLocale,
          defaultLanguage,
          urlPrefixMode,
        });

        sectionItems.push({
          id: p.id,
          label,
          url,
          status: p.status,
          locale: effectiveLocale,
          fallback_locale: fallbackLocale,
        });
      }
    }

    if (isRoot) {
      const rootHasRequestedLocale = startPage
        ? isPageAvailableInLocale(
            startPage,
            requestedLocale,
            effectiveSiteLangs,
            defaultLanguage
          )
        : true;
      const rootLocale =
        startPage && !rootHasRequestedLocale
          ? resolvePageFallbackLocale(startPage, effectiveSiteLangs, defaultLanguage)
          : requestedLocale;
      const rootFallbackLocale =
        rootLocale !== requestedLocale ? rootLocale : null;

      const rootName =
        rootLocale !== defaultLanguage
          ? getSectionTranslatedName(s.translations, rootLocale) ||
            (startPage
              ? resolveLocalizedPageLabel(startPage, rootLocale, defaultLanguage)
              : null) ||
            s.name
          : s.name;

      result.push({
        id: s.id,
        name: rootName,
        translations: s.translations,
        is_root: true,
        start_page_id: s.start_page_id ?? null,
        start_page_url: getPageUrl({
          isHomepage: true,
          locale: rootLocale,
          defaultLanguage,
          urlPrefixMode,
        }),
        fallback_locale: rootFallbackLocale,
        items: sectionItems,
      });
      continue;
    }

    // Non-root section
    const translatedSectionName =
      requestedLocale === defaultLanguage
        ? normalizeText(s.name)
        : getSectionTranslatedName(s.translations, requestedLocale);
    const hasSectionTranslation = Boolean(translatedSectionName);
    const hasStartPageConfigured = s.start_page_id != null;
    const startPageAllowed = Boolean(startPage && (isAdmin || isPageVisible(startPage)));
    const startPageHasRequestedLocale = Boolean(
      startPageAllowed &&
        startPage &&
        isPageAvailableInLocale(
          startPage,
          requestedLocale,
          effectiveSiteLangs,
          defaultLanguage
        )
    );

    const isSectionAvailableInLocale = hasStartPageConfigured
      ? hasSectionTranslation && startPageHasRequestedLocale
      : hasSectionTranslation && sectionItems.length > 0;

    if (!isSectionAvailableInLocale && !navigationSettings.showUntranslatedSections) {
      continue;
    }

    let startPageUrl: string | null = null;
    let fallbackLocale: string | null = null;

    if (startPageAllowed && startPage) {
      const effectiveStartLocale = startPageHasRequestedLocale
        ? requestedLocale
        : resolvePageFallbackLocale(startPage, effectiveSiteLangs, defaultLanguage);
      fallbackLocale =
        effectiveStartLocale !== requestedLocale ? effectiveStartLocale : null;

      startPageUrl = getPageUrl({
        page: {
          id: startPage.id,
          slug: startPage.slug,
          slug_mode: startPage.slug_mode,
          translations: startPage.translations?.map((t) => ({
            locale: t.locale,
            slug: t.slug,
            page_title: t.page_title || undefined,
          })),
        },
        locale: effectiveStartLocale,
        defaultLanguage,
        urlPrefixMode,
      });
    }

    const sectionName =
      translatedSectionName ||
      (startPageAllowed && startPage && startPageHasRequestedLocale
        ? resolveLocalizedPageLabel(startPage, requestedLocale, defaultLanguage)
        : null) ||
      s.name;

    result.push({
      id: s.id,
      name: sectionName,
      translations: s.translations,
      is_root: false,
      start_page_id: s.start_page_id ?? null,
      start_page_url: startPageUrl,
      fallback_locale: fallbackLocale,
      items: sectionItems,
    });
  }

  return result;
}
