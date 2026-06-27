/**
 * System-wide language and localization definitions.
 * Serves as the Single Source of Truth across the CMS.
 */

export type SupportedLocale = "sv" | "en" | "de" | "fi" | "no" | "da";

export type AdminLanguage = "en" | "sv";

export interface LanguageDefinition {
  locale: SupportedLocale;
  code: string;
  flag: string;
  name: string;
  nativeName: string;
  subtitle: string;
  locked: boolean;
}

export interface AdminLanguageDefinition {
  locale: AdminLanguage;
  code: string;
  name: string;
  subtitle: string;
  isDefault: boolean;
}

export interface LanguageMetaItem {
  code: string;
  flag: string;
  label: string;
  labelSv: string;
  nativeName: string;
}

export const DEFAULT_ACTIVE_LANGUAGES: readonly SupportedLocale[] = [
  "sv",
  "en",
  "de",
] as const;

export const DEFAULT_SITE_LANGUAGE: SupportedLocale = "sv";
export const DEFAULT_LANGUAGE_URL_PREFIX = "with-prefix" as const;

export const DEFAULT_ADMIN_LANGUAGE: AdminLanguage = "en";

export const AVAILABLE_LANGUAGES: readonly LanguageDefinition[] = [
  {
    locale: "sv",
    code: "SE",
    flag: "🇸🇪",
    name: "Swedish",
    nativeName: "Svenska",
    subtitle: "Primary system & content language",
    locked: false,
  },
  {
    locale: "en",
    code: "GB",
    flag: "🇬🇧",
    name: "English",
    nativeName: "English",
    subtitle: "International translations & English visitors",
    locked: false,
  },
  {
    locale: "de",
    code: "DE",
    flag: "🇩🇪",
    name: "German",
    nativeName: "Deutsch",
    subtitle: "German translations for DACH market guests",
    locked: false,
  },
  {
    locale: "fi",
    code: "FI",
    flag: "🇫🇮",
    name: "Finnish",
    nativeName: "Suomi",
    subtitle: "Finnish translations for Nordic visitors",
    locked: false,
  },
  {
    locale: "no",
    code: "NO",
    flag: "🇳🇴",
    name: "Norwegian",
    nativeName: "Norsk",
    subtitle: "Norwegian translations for Nordic visitors",
    locked: false,
  },
  {
    locale: "da",
    code: "DK",
    flag: "🇩🇰",
    name: "Danish",
    nativeName: "Dansk",
    subtitle: "Danish translations for Nordic visitors",
    locked: false,
  },
] as const;

export const ADMIN_LANGUAGES: readonly AdminLanguageDefinition[] = [
  {
    locale: "en",
    code: "GB",
    name: "English",
    subtitle: "Default administration interface language",
    isDefault: true,
  },
  {
    locale: "sv",
    code: "SE",
    name: "Svenska",
    subtitle: "Svenskt administrationsgränssnitt",
    isDefault: false,
  },
] as const;

export const LANGUAGE_META: Record<string, LanguageMetaItem> = {
  sv: { code: "SE", flag: "🇸🇪", label: "Swedish", labelSv: "Svenska", nativeName: "Svenska" },
  en: { code: "GB", flag: "🇬🇧", label: "English", labelSv: "Engelska", nativeName: "English" },
  de: { code: "DE", flag: "🇩🇪", label: "German", labelSv: "Tyska", nativeName: "Deutsch" },
  fi: { code: "FI", flag: "🇫🇮", label: "Finnish", labelSv: "Finska", nativeName: "Suomi" },
  no: { code: "NO", flag: "🇳🇴", label: "Norwegian", labelSv: "Norska", nativeName: "Norsk" },
  da: { code: "DK", flag: "🇩🇰", label: "Danish", labelSv: "Danska", nativeName: "Dansk" },
};

/**
 * Returns metadata (code, flag, label, labelSv, nativeName) for any locale with safe fallback.
 */
export function getLanguageMeta(locale: string): LanguageMetaItem {
  const normalized = (locale || "").toLowerCase().trim();
  if (LANGUAGE_META[normalized]) {
    return LANGUAGE_META[normalized];
  }
  const fallbackName = normalized ? normalized.toUpperCase() : "Unknown";
  return {
    code: normalized ? normalized.toUpperCase().slice(0, 3) : "—",
    flag: "🌐",
    label: fallbackName,
    labelSv: normalized ? fallbackName : "Okänt",
    nativeName: fallbackName,
  };
}

/**
 * Returns the localized language name for admin UI according to adminLanguage.
 */
export function getAdminLanguageLabel(
  locale: string,
  adminLanguage: AdminLanguage = "en"
): string {
  const meta = getLanguageMeta(locale);
  return adminLanguage === "sv" ? meta.labelSv : meta.label;
}

