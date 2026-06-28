import { AdminLanguage, SupportedLocale } from "@cms/constants/languages";

export interface GallerySettings {
  layout: "grid" | "bento" | "carousel";
  columns: 2 | 3 | 4;
  aspectRatio: "16/9" | "4/3" | "3/2" | "1/1";
  captionPosition: "lightbox" | "both" | "hidden";
  showThumbnails: boolean;
}

export const DEFAULT_GALLERY_SETTINGS: GallerySettings = {
  layout: "grid",
  columns: 3,
  aspectRatio: "16/9",
  captionPosition: "both",
  showThumbnails: true,
};

export type DefaultTurnoverDay = "SUNDAY" | "SATURDAY";
export type BookingSettingScope = "GLOBAL" | "PER_OBJECT";
export type AllowedBookingPeriods = "ALL" | "PERIODS_AND_WEEKS" | "FULL_WEEKS_ONLY";
export type DefaultLanguageUrlPrefix = "without-prefix" | "with-prefix";

export interface BookingSettings {
  defaultTurnoverDay: DefaultTurnoverDay;
  checkInTime: string;
  checkOutTime: string;
  allowedBookingPeriods: AllowedBookingPeriods;
  allowCustomDays: boolean;
  turnoverDayScope: BookingSettingScope;
  checkTimesScope: BookingSettingScope;
  customDaysScope: BookingSettingScope;
  bookingSearchPageSlug?: string;
}

export const DEFAULT_BOOKING_SETTINGS: BookingSettings = {
  defaultTurnoverDay: "SUNDAY",
  checkInTime: "15:00",
  checkOutTime: "11:00",
  allowedBookingPeriods: "ALL",
  allowCustomDays: true,
  turnoverDayScope: "GLOBAL",
  checkTimesScope: "GLOBAL",
  customDaysScope: "GLOBAL",
  bookingSearchPageSlug: "",
};

export interface ObjectBookingSettings {
  defaultTurnoverDay?: DefaultTurnoverDay;
  checkInTime?: string;
  checkOutTime?: string;
  allowedBookingPeriods?: AllowedBookingPeriods;
  allowCustomDays?: boolean;
}

export type AiTranslationProvider = "gemini" | "openai" | "anthropic" | "deepl";
export type AiApiKeySource = "admin" | "env" | "none";
export type AiTranslationLogType = "test" | "translation";

export interface AiTranslationLogEntry {
  id: string;
  type: AiTranslationLogType;
  success: boolean;
  provider: AiTranslationProvider;
  model: string;
  timestamp: string;
  httpStatus?: number;
  durationMs?: number;
  sourceLang?: string;
  targetLang?: string;
  error?: string;
}

export interface AiTranslationStatusSummary {
  latestTestSuccess: AiTranslationLogEntry | null;
  latestTestError: AiTranslationLogEntry | null;
  latestTranslationSuccess: AiTranslationLogEntry | null;
  latestTranslationError: AiTranslationLogEntry | null;
  activeModelStatus: "healthy" | "failing" | "untested";
  activeModelLastCheckedAt: string | null;
}

export interface AiModelOption {
  id: string;
  label: string;
  description?: string;
}

export interface AiTranslationPublicSettings {
  enabled: boolean;
  provider: AiTranslationProvider;
  model: string;
  variantCount: 1 | 3;
  configured: boolean;
}

export const AI_REQUEST_TIMEOUT_OPTIONS = [
  20000,
  35000,
  60000,
  90000,
  120000,
] as const;

export interface AiTranslationAdminSettings extends AiTranslationPublicSettings {
  hasApiKey: boolean;
  maskedApiKey: string | null;
  keySource: AiApiKeySource;
  requestTimeoutMs: number;
}

export interface AiTranslationSettingsUpdate {
  enabled?: boolean;
  provider?: AiTranslationProvider;
  model?: string;
  variantCount?: 1 | 3;
  requestTimeoutMs?: number;
  apiKey?: string;
  clearApiKey?: boolean;
}

export const DEFAULT_AI_TRANSLATION_SETTINGS: AiTranslationPublicSettings = {
  enabled: false,
  provider: "gemini",
  model: "gemini-flash-lite-latest",
  variantCount: 3,
  configured: false,
};

export type LanguageSwitcherUnavailableBehavior = "hide" | "home-fallback";

export interface LanguageSwitcherSettings {
  unavailablePageBehavior: LanguageSwitcherUnavailableBehavior;
  showWhenSinglePageLanguage: boolean;
}

export const DEFAULT_LANGUAGE_SWITCHER_SETTINGS: LanguageSwitcherSettings = {
  unavailablePageBehavior: "hide",
  showWhenSinglePageLanguage: false,
};

export interface NavigationLanguageSettings {
  showUntranslatedSections: boolean;
  showUntranslatedSubpages: boolean;
}

export const DEFAULT_NAVIGATION_LANGUAGE_SETTINGS: NavigationLanguageSettings = {
  showUntranslatedSections: false,
  showUntranslatedSubpages: false,
};

export interface CmsSettingsData {
  activeLanguages: string[];
  defaultLanguage?: SupportedLocale;
  defaultLanguageUrlPrefix?: DefaultLanguageUrlPrefix;
  adminLanguage: AdminLanguage;
  titleSuffix?: string;
  gallerySettings: GallerySettings;
  bookingSettings?: BookingSettings;
  languageSwitcherSettings?: LanguageSwitcherSettings;
  navigationLanguageSettings?: NavigationLanguageSettings;
  aiTranslation?: AiTranslationPublicSettings;
}

export type { AdminLanguage, SupportedLocale };
