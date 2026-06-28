"use client";

import React, { useState, useEffect, useId } from "react";
import { useTranslations } from "next-intl";
import { Globe, Languages, Check, Save, Lock, Images, LayoutGrid, FileText } from "lucide-react";
import {
  Badge,
  Button,
  Card,
  Checkbox,
  FlagIcon,
  FormField,
  Input,
  Label,
  NativeSelect,
  SegmentedControl,
  SelectableCard,
  SelectableCardGroup,
  Switch,
} from "@cms/components/ui";
import { cn } from "@cms/utils/cn";
import {
  AVAILABLE_LANGUAGES,
  ADMIN_LANGUAGES,
  AdminLanguage,
  DEFAULT_ACTIVE_LANGUAGES,
  DEFAULT_SITE_LANGUAGE,
  DEFAULT_LANGUAGE_URL_PREFIX,
  SupportedLocale,
} from "@cms/constants/languages";
import {
  GallerySettings,
  DEFAULT_GALLERY_SETTINGS,
  DefaultLanguageUrlPrefix,
  LanguageSwitcherSettings,
  LanguageSwitcherUnavailableBehavior,
  DEFAULT_LANGUAGE_SWITCHER_SETTINGS,
  NavigationLanguageSettings,
  DEFAULT_NAVIGATION_LANGUAGE_SETTINGS,
} from "@cms/types/settings";
import { AiTranslationSettingsCard } from "../components/ai-translation-settings-card";

export interface SettingsViewProps {
  activeLanguages: string[];
  defaultLanguage?: SupportedLocale;
  defaultLanguageUrlPrefix?: DefaultLanguageUrlPrefix;
  adminLanguage?: AdminLanguage;
  titleSuffix?: string;
  gallerySettings?: GallerySettings;
  languageSwitcherSettings?: LanguageSwitcherSettings;
  navigationLanguageSettings?: NavigationLanguageSettings;
  onSaveSettings: (data: {
    activeLanguages: string[];
    defaultLanguage?: SupportedLocale;
    defaultLanguageUrlPrefix?: DefaultLanguageUrlPrefix;
    adminLanguage: AdminLanguage;
    titleSuffix?: string;
    gallerySettings: GallerySettings;
    languageSwitcherSettings: LanguageSwitcherSettings;
    navigationLanguageSettings: NavigationLanguageSettings;
  }) => Promise<void>;
}

export function SettingsView({
  activeLanguages,
  defaultLanguage = DEFAULT_SITE_LANGUAGE,
  defaultLanguageUrlPrefix = DEFAULT_LANGUAGE_URL_PREFIX,
  adminLanguage = "en",
  titleSuffix = "",
  gallerySettings = DEFAULT_GALLERY_SETTINGS,
  languageSwitcherSettings = DEFAULT_LANGUAGE_SWITCHER_SETTINGS,
  navigationLanguageSettings = DEFAULT_NAVIGATION_LANGUAGE_SETTINGS,
  onSaveSettings,
}: SettingsViewProps) {
  const t = useTranslations("settings");
  const tCommon = useTranslations("common");

  const showThumbnailsId = useId();
  const singlePageSwitcherId = useId();
  const showUntranslatedSectionsId = useId();
  const showUntranslatedSubpagesId = useId();
  const titleSuffixId = useId();

  const [selectedTitleSuffix, setSelectedTitleSuffix] = useState<string>(
    titleSuffix || ""
  );

  const [selectedDefaultLanguage, setSelectedDefaultLanguage] = useState<SupportedLocale>(
    defaultLanguage || DEFAULT_SITE_LANGUAGE
  );
  const [selectedUrlPrefix, setSelectedUrlPrefix] = useState<DefaultLanguageUrlPrefix>(
    defaultLanguageUrlPrefix || DEFAULT_LANGUAGE_URL_PREFIX
  );
  const [selectedLanguages, setSelectedLanguages] = useState<string[]>(() => {
    const list = Array.isArray(activeLanguages) && activeLanguages.length > 0
      ? activeLanguages
      : [...DEFAULT_ACTIVE_LANGUAGES];
    const def = defaultLanguage || DEFAULT_SITE_LANGUAGE;
    return Array.from(new Set([def, ...list]));
  });
  const [selectedAdminLanguage, setSelectedAdminLanguage] = useState<"en" | "sv">(
    adminLanguage || "en"
  );
  const [selectedGallerySettings, setSelectedGallerySettings] =
    useState<GallerySettings>({
      ...DEFAULT_GALLERY_SETTINGS,
      ...gallerySettings,
    });
  const [selectedLanguageSwitcherSettings, setSelectedLanguageSwitcherSettings] =
    useState<LanguageSwitcherSettings>({
      ...DEFAULT_LANGUAGE_SWITCHER_SETTINGS,
      ...languageSwitcherSettings,
    });
  const [selectedNavigationLanguageSettings, setSelectedNavigationLanguageSettings] =
    useState<NavigationLanguageSettings>({
      ...DEFAULT_NAVIGATION_LANGUAGE_SETTINGS,
      ...navigationLanguageSettings,
    });
  const [isSaving, setIsSaving] = useState(false);
  const [savedSuccess, setSavedSuccess] = useState(false);

  useEffect(() => {
    if (defaultLanguage) {
      setSelectedDefaultLanguage(defaultLanguage);
    }
  }, [defaultLanguage]);

  useEffect(() => {
    if (defaultLanguageUrlPrefix) {
      setSelectedUrlPrefix(defaultLanguageUrlPrefix);
    }
  }, [defaultLanguageUrlPrefix]);

  useEffect(() => {
    const def = selectedDefaultLanguage;
    const list = Array.isArray(activeLanguages) && activeLanguages.length > 0
      ? activeLanguages
      : [...DEFAULT_ACTIVE_LANGUAGES];
    setSelectedLanguages(Array.from(new Set([def, ...list])));
  }, [activeLanguages, selectedDefaultLanguage]);

  useEffect(() => {
    if (adminLanguage) {
      setSelectedAdminLanguage(adminLanguage);
    }
  }, [adminLanguage]);

  useEffect(() => {
    setSelectedTitleSuffix(titleSuffix || "");
  }, [titleSuffix]);

  useEffect(() => {
    if (gallerySettings) {
      setSelectedGallerySettings({
        ...DEFAULT_GALLERY_SETTINGS,
        ...gallerySettings,
      });
    }
  }, [gallerySettings]);

  useEffect(() => {
    if (languageSwitcherSettings) {
      setSelectedLanguageSwitcherSettings({
        ...DEFAULT_LANGUAGE_SWITCHER_SETTINGS,
        ...languageSwitcherSettings,
      });
    }
  }, [languageSwitcherSettings]);

  useEffect(() => {
    if (navigationLanguageSettings) {
      setSelectedNavigationLanguageSettings({
        ...DEFAULT_NAVIGATION_LANGUAGE_SETTINGS,
        ...navigationLanguageSettings,
      });
    }
  }, [navigationLanguageSettings]);

  const toggleLanguage = (locale: SupportedLocale) => {
    if (locale === selectedDefaultLanguage) return;
    setSelectedLanguages((prev) => {
      if (prev.includes(locale)) {
        if (prev.length <= 1) return prev;
        return prev.filter((l) => l !== locale);
      }
      return [...prev, locale];
    });
  };

  const setAsDefault = (locale: SupportedLocale) => {
    setSelectedDefaultLanguage(locale);
    setSelectedLanguages((prev) =>
      prev.includes(locale) ? prev : [...prev, locale]
    );
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSaving(true);
    setSavedSuccess(false);
    try {
      await onSaveSettings({
        activeLanguages: Array.from(
          new Set([selectedDefaultLanguage, ...selectedLanguages])
        ),
        defaultLanguage: selectedDefaultLanguage,
        defaultLanguageUrlPrefix: selectedUrlPrefix,
        adminLanguage: selectedAdminLanguage,
        titleSuffix: selectedTitleSuffix,
        gallerySettings: selectedGallerySettings,
        languageSwitcherSettings: selectedLanguageSwitcherSettings,
        navigationLanguageSettings: selectedNavigationLanguageSettings,
      });
      setSavedSuccess(true);
      setTimeout(() => setSavedSuccess(false), 3000);
    } finally {
      setIsSaving(false);
    }
  };

  const otherExampleLocale =
    selectedLanguages.find((l) => l !== selectedDefaultLanguage) ||
    (selectedDefaultLanguage === "sv" ? "en" : "sv");

  return (
    <div className="space-y-6 max-w-4xl pb-12">
      <form onSubmit={handleSave} className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-800 pb-5">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-white">
            {t("title")}
          </h1>
          <p className="mt-1 text-xs text-slate-400">
            {t("subtitle")}
          </p>
        </div>

        <Button
          type="submit"
          variant="adminPrimary"
          size="default"
          disabled={isSaving}
        >
          {savedSuccess ? (
            <>
              <Check className="cms-icon-md" />
              <span>{tCommon("saved")}</span>
            </>
          ) : (
            <>
              <Save className="cms-icon-md" />
              <span>{isSaving ? tCommon("loading") : t("saveSettings")}</span>
            </>
          )}
        </Button>
      </div>

      {/* Card 1: Site Language Configuration */}
      <Card variant="admin" className="p-6">
        <div className="flex items-start gap-3 mb-5 pb-4 border-b border-slate-800/80">
          <div className="w-9 h-9 rounded-xl bg-sky-500/10 border border-sky-500/20 flex items-center justify-center text-sky-400 shrink-0">
            <Globe className="cms-icon-md" />
          </div>
          <div>
            <h2 className="text-base font-semibold text-white">
              {t("siteLanguageTitle")}
            </h2>
            <p className="mt-0.5 text-xs text-slate-400 leading-relaxed">
              {t("siteLanguageDesc")}
            </p>
          </div>
        </div>

        <div className="space-y-6">
          <div>
            <span className="block text-xs font-semibold text-slate-300 mb-1">
              {t("activeLanguages")}
            </span>
            <p className="text-xs text-slate-400 mb-3">
              {t("siteDefaultLanguageDesc")}
            </p>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {AVAILABLE_LANGUAGES.map((lang) => {
                const isChecked = selectedLanguages.includes(lang.locale);
                const isDefault = selectedDefaultLanguage === lang.locale;
                const inputId = `site-lang-${lang.locale}`;
                return (
                  <div
                    key={lang.locale}
                    className={cn(
                      "flex items-center justify-between gap-3 rounded-admin-card border p-3.5 transition select-none",
                      isDefault
                        ? "border-sky-500/50 bg-sky-950/20 ring-1 ring-sky-500/30"
                        : isChecked
                        ? "border-admin-accent bg-admin-surface"
                        : "border-admin-border bg-admin-surface-subtle hover:border-admin-border-hover hover:bg-admin-surface"
                    )}
                  >
                    <label
                      htmlFor={inputId}
                      className="flex items-center gap-3 min-w-0 cursor-pointer flex-1"
                    >
                      <Checkbox
                        id={inputId}
                        checked={isChecked}
                        disabled={isDefault}
                        onCheckedChange={() => toggleLanguage(lang.locale)}
                      />

                      <FlagIcon code={lang.locale} size="md" />

                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="text-xs font-semibold text-white">
                            {lang.name}
                          </span>
                          <Badge variant="adminMuted" size="xs" className="cms-text-code">
                            {lang.code}
                          </Badge>
                        </div>
                        <p className="cms-text-meta truncate mt-0.5">
                          {lang.subtitle}
                        </p>
                      </div>
                    </label>

                    <div className="flex items-center gap-2 shrink-0">
                      {isDefault ? (
                        <Badge variant="adminAccent" size="sm">
                          <Lock className="cms-icon-xs" />
                          <span>{t("isDefaultLanguage")}</span>
                        </Badge>
                      ) : isChecked ? (
                        <Button
                          type="button"
                          variant="adminOutline"
                          size="sm"
                          className="text-[11px] h-7 px-2"
                          onClick={() => setAsDefault(lang.locale)}
                        >
                          {t("setAsDefault")}
                        </Button>
                      ) : null}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Default Language URL Prefix */}
          <div className="pt-4 border-t border-slate-800/80">
            <span className="block text-xs font-semibold text-white mb-1">
              {t("defaultLanguageUrlPrefixTitle")}
            </span>
            <p className="text-xs text-slate-400 mb-3">
              {t("defaultLanguageUrlPrefixDesc")}
            </p>

            <SelectableCardGroup<DefaultLanguageUrlPrefix>
              value={selectedUrlPrefix}
              onChange={setSelectedUrlPrefix}
              aria-label={t("defaultLanguageUrlPrefixTitle")}
              className="grid grid-cols-1 sm:grid-cols-2 gap-3"
            >
              <SelectableCard
                value="without-prefix"
                indicator="radio"
                className="p-4 flex-col items-start gap-3 justify-between"
              >
                <div className="w-full">
                  <span className="text-xs font-semibold text-white block">
                    {t("withoutPrefix")}
                  </span>
                  <p className="cms-text-meta mt-1">
                    {t("withoutPrefixDesc")}
                  </p>
                </div>

                <div className="w-full rounded-lg bg-slate-950/80 border border-slate-800/80 p-2.5 space-y-1.5 font-mono text-[11px] text-slate-400">
                  <div className="flex items-center gap-3">
                    <span className="text-slate-500 w-36 shrink-0">{t("urlExampleStartpage")}:</span>
                    <span className="text-sky-400 font-semibold">/</span>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="text-slate-500 w-36 shrink-0">
                      {t("urlExampleSubpage")} ({selectedDefaultLanguage}):
                    </span>
                    <span className="text-sky-400 font-semibold">/om-oss</span>
                  </div>
                  {otherExampleLocale && (
                    <div className="flex items-center gap-3">
                      <span className="text-slate-500 w-36 shrink-0">
                        {t("urlExampleSubpage")} ({otherExampleLocale}):
                      </span>
                      <span className="text-sky-300">
                        /{otherExampleLocale}/about-us
                      </span>
                    </div>
                  )}
                </div>
              </SelectableCard>

              <SelectableCard
                value="with-prefix"
                indicator="radio"
                className="p-4 flex-col items-start gap-3 justify-between"
              >
                <div className="w-full">
                  <span className="text-xs font-semibold text-white block">
                    {t("withPrefix")}
                  </span>
                  <p className="cms-text-meta mt-1">
                    {t("withPrefixDesc")}
                  </p>
                </div>

                <div className="w-full rounded-lg bg-slate-950/80 border border-slate-800/80 p-2.5 space-y-1.5 font-mono text-[11px] text-slate-400">
                  <div className="flex items-center gap-3">
                    <span className="text-slate-500 w-36 shrink-0">{t("urlExampleStartpage")}:</span>
                    <span className="text-sky-400 font-semibold">
                      /{selectedDefaultLanguage}
                    </span>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="text-slate-500 w-36 shrink-0">
                      {t("urlExampleSubpage")} ({selectedDefaultLanguage}):
                    </span>
                    <span className="text-sky-400 font-semibold">
                      /{selectedDefaultLanguage}/om-oss
                    </span>
                  </div>
                  {otherExampleLocale && (
                    <div className="flex items-center gap-3">
                      <span className="text-slate-500 w-36 shrink-0">
                        {t("urlExampleSubpage")} ({otherExampleLocale}):
                      </span>
                      <span className="text-sky-300">
                        /{otherExampleLocale}/about-us
                      </span>
                    </div>
                  )}
                </div>
              </SelectableCard>
            </SelectableCardGroup>
          </div>

          {/* Public Language Switcher Settings */}
          <div className="pt-4 border-t border-slate-800/80 space-y-4">
            <div>
              <span className="block text-xs font-semibold text-white mb-1">
                {t("languageSwitcherTitle")}
              </span>
              <p className="text-xs text-slate-400">
                {t("languageSwitcherDesc")}
              </p>
            </div>

            <div>
              <span className="block text-xs font-semibold text-slate-300 mb-2">
                {t("languageSwitcherUnavailableTitle")}
              </span>
              <SelectableCardGroup<LanguageSwitcherUnavailableBehavior>
                value={selectedLanguageSwitcherSettings.unavailablePageBehavior}
                onChange={(val) =>
                  setSelectedLanguageSwitcherSettings((prev) => ({
                    ...prev,
                    unavailablePageBehavior: val,
                  }))
                }
                aria-label={t("languageSwitcherUnavailableTitle")}
                className="grid grid-cols-1 sm:grid-cols-2 gap-3"
              >
                <SelectableCard
                  value="hide"
                  indicator="radio"
                  className="p-4 flex-col items-start gap-1.5"
                >
                  <span className="text-xs font-semibold text-white">
                    {t("languageSwitcherHideTitle")}
                  </span>
                  <p className="cms-text-meta">
                    {t("languageSwitcherHideDesc")}
                  </p>
                </SelectableCard>

                <SelectableCard
                  value="home-fallback"
                  indicator="radio"
                  className="p-4 flex-col items-start gap-1.5"
                >
                  <span className="text-xs font-semibold text-white">
                    {t("languageSwitcherHomeFallbackTitle")}
                  </span>
                  <p className="cms-text-meta">
                    {t("languageSwitcherHomeFallbackDesc")}
                  </p>
                </SelectableCard>
              </SelectableCardGroup>
            </div>

            <div className="flex items-center justify-between gap-4 rounded-admin-card border border-admin-border bg-admin-surface-subtle p-4">
              <div className="min-w-0">
                <Label
                  htmlFor={singlePageSwitcherId}
                  variant="admin"
                  className="text-xs font-semibold text-white cursor-pointer"
                >
                  {t("languageSwitcherSinglePageTitle")}
                </Label>
                <p className="cms-text-meta mt-0.5">
                  {t("languageSwitcherSinglePageDesc")}
                </p>
              </div>
              <Switch
                id={singlePageSwitcherId}
                checked={selectedLanguageSwitcherSettings.showWhenSinglePageLanguage}
                onCheckedChange={(checked) =>
                  setSelectedLanguageSwitcherSettings((prev) => ({
                    ...prev,
                    showWhenSinglePageLanguage: checked,
                  }))
                }
              />
            </div>
          </div>

          {/* Multilingual Navigation Menus Settings */}
          <div className="pt-4 border-t border-slate-800/80 space-y-4">
            <div>
              <span className="block text-xs font-semibold text-white mb-1">
                {t("navigationLanguageTitle")}
              </span>
              <p className="text-xs text-slate-400">
                {t("navigationLanguageDesc")}
              </p>
            </div>

            <div className="space-y-3">
              <div className="flex items-center justify-between gap-4 rounded-admin-card border border-admin-border bg-admin-surface-subtle p-4">
                <div className="min-w-0">
                  <Label
                    htmlFor={showUntranslatedSectionsId}
                    variant="admin"
                    className="text-xs font-semibold text-white cursor-pointer"
                  >
                    {t("navigationShowUntranslatedSectionsTitle")}
                  </Label>
                  <p className="cms-text-meta mt-0.5">
                    {t("navigationShowUntranslatedSectionsDesc")}
                  </p>
                </div>
                <Switch
                  id={showUntranslatedSectionsId}
                  checked={selectedNavigationLanguageSettings.showUntranslatedSections}
                  onCheckedChange={(checked) =>
                    setSelectedNavigationLanguageSettings((prev) => ({
                      ...prev,
                      showUntranslatedSections: checked,
                    }))
                  }
                />
              </div>

              <div className="flex items-center justify-between gap-4 rounded-admin-card border border-admin-border bg-admin-surface-subtle p-4">
                <div className="min-w-0">
                  <Label
                    htmlFor={showUntranslatedSubpagesId}
                    variant="admin"
                    className="text-xs font-semibold text-white cursor-pointer"
                  >
                    {t("navigationShowUntranslatedSubpagesTitle")}
                  </Label>
                  <p className="cms-text-meta mt-0.5">
                    {t("navigationShowUntranslatedSubpagesDesc")}
                  </p>
                </div>
                <Switch
                  id={showUntranslatedSubpagesId}
                  checked={selectedNavigationLanguageSettings.showUntranslatedSubpages}
                  onCheckedChange={(checked) =>
                    setSelectedNavigationLanguageSettings((prev) => ({
                      ...prev,
                      showUntranslatedSubpages: checked,
                    }))
                  }
                />
              </div>
            </div>
          </div>
        </div>
      </Card>

      {/* Card 2: Admin Language Configuration */}
      <Card variant="admin" className="p-6">
        <div className="flex items-start gap-3 mb-5 pb-4 border-b border-slate-800/80">
          <div className="w-9 h-9 rounded-xl bg-sky-500/10 border border-sky-500/20 flex items-center justify-center text-sky-400 shrink-0">
            <Languages className="cms-icon-md" />
          </div>
          <div>
            <h2 className="text-base font-semibold text-white">
              {t("adminLanguageTitle")}
            </h2>
            <p className="mt-0.5 text-xs text-slate-400 leading-relaxed">
              {t("adminLanguageDesc")}
            </p>
          </div>
        </div>

        <SelectableCardGroup<"en" | "sv">
          value={selectedAdminLanguage}
          onChange={setSelectedAdminLanguage}
          aria-label={t("adminLanguageTitle")}
          className="grid grid-cols-1 sm:grid-cols-2 gap-3"
        >
          {ADMIN_LANGUAGES.map((lang) => (
            <SelectableCard
              key={lang.locale}
              value={lang.locale}
              indicator="radio"
              className="p-3.5 justify-between flex-row items-center"
            >
              <div className="flex items-center gap-3 min-w-0 pr-8">
                <FlagIcon code={lang.locale} size="md" />

                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-semibold text-white">
                      {lang.name}
                    </span>
                    <Badge variant="adminMuted" size="xs" className="cms-text-code">
                      {lang.code}
                    </Badge>
                  </div>
                  <p className="cms-text-meta truncate mt-0.5">
                    {lang.subtitle}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-1.5 shrink-0 pr-8">
                {lang.isDefault && (
                  <Badge variant="adminMuted" size="sm">
                    {t("defaultBadge")}
                  </Badge>
                )}
                {selectedAdminLanguage === lang.locale && (
                  <Badge variant="adminAccent" size="sm">
                    <Check className="cms-icon-xs" />
                    <span>{tCommon("active")}</span>
                  </Badge>
                )}
              </div>
            </SelectableCard>
          ))}
        </SelectableCardGroup>
      </Card>

      {/* Card 3: Gallery Configuration */}
      <Card variant="admin" className="p-6">
        <div className="flex items-start gap-3 mb-5 pb-4 border-b border-slate-800/80">
          <div className="w-9 h-9 rounded-xl bg-sky-500/10 border border-sky-500/20 flex items-center justify-center text-sky-400 shrink-0">
            <Images className="cms-icon-md" />
          </div>
          <div>
            <h2 className="text-base font-semibold text-white">
              {t("galleryConfigTitle")}
            </h2>
            <p className="mt-0.5 text-xs text-slate-400 leading-relaxed">
              {t("galleryConfigDesc")}
            </p>
          </div>
        </div>

        <div className="space-y-6">
          {/* Default Gallery Layout */}
          <div>
            <span className="block text-xs font-semibold text-slate-300 mb-2">
              {t("defaultGalleryLayout")}
            </span>
            <SelectableCardGroup<"grid" | "bento" | "carousel">
              value={selectedGallerySettings.layout}
              onChange={(val) =>
                setSelectedGallerySettings((prev) => ({
                  ...prev,
                  layout: val,
                }))
              }
              aria-label={t("defaultGalleryLayout")}
              className="grid grid-cols-1 sm:grid-cols-3 gap-3"
            >
              {[
                {
                  id: "grid" as const,
                  title: "Grid",
                  desc: t("layoutGridDesc"),
                },
                {
                  id: "bento" as const,
                  title: "Hero + Grid (Bento)",
                  desc: t("layoutBentoDesc"),
                },
                {
                  id: "carousel" as const,
                  title: "Carousel / Slider",
                  desc: t("layoutCarouselDesc"),
                },
              ].map((opt) => (
                <SelectableCard
                  key={opt.id}
                  value={opt.id}
                  indicator="check"
                  className="p-3.5"
                >
                  <div className="flex items-center justify-between w-full mb-1 pr-6">
                    <span className="text-xs font-semibold text-white flex items-center gap-1.5">
                      <LayoutGrid className="cms-icon-sm text-sky-400" />
                      {opt.title}
                    </span>
                  </div>
                  <span className="cms-text-meta leading-snug">
                    {opt.desc}
                  </span>
                </SelectableCard>
              ))}
            </SelectableCardGroup>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            {/* Grid Columns */}
            {(() => {
              const isColumnsDisabled =
                selectedGallerySettings.layout !== "grid";
              return (
                <div
                  className={cn(
                    "transition-opacity",
                    isColumnsDisabled && "opacity-40"
                  )}
                >
                  <span className="block text-xs font-semibold text-slate-300 mb-2">
                    {t("gridColumns")}
                  </span>
                  <SegmentedControl<2 | 3 | 4>
                    size="sm"
                    aria-label={t("gridColumns")}
                    disabled={isColumnsDisabled}
                    value={selectedGallerySettings.columns}
                    onChange={(cols) =>
                      setSelectedGallerySettings((prev) => ({
                        ...prev,
                        columns: cols,
                      }))
                    }
                    options={[
                      { value: 2, label: t("colsCount", { count: 2 }) },
                      { value: 3, label: t("colsCount", { count: 3 }) },
                      { value: 4, label: t("colsCount", { count: 4 }) },
                    ]}
                    className="w-full justify-between"
                  />
                  <p className="mt-1.5 cms-text-meta text-slate-500">
                    {isColumnsDisabled
                      ? t("columnsDisabledHelp")
                      : t("columnsActiveHelp")}
                  </p>
                </div>
              );
            })()}

            {/* Thumbnail Aspect Ratio */}
            {(() => {
              const isAspectRatioDisabled =
                selectedGallerySettings.layout === "bento";
              return (
                <div
                  className={cn(
                    "transition-opacity",
                    isAspectRatioDisabled && "opacity-40"
                  )}
                >
                  <span className="block text-xs font-semibold text-slate-300 mb-2">
                    {t("thumbnailAspectRatio")}
                  </span>
                  <SegmentedControl<"16/9" | "4/3" | "3/2" | "1/1">
                    size="sm"
                    aria-label={t("thumbnailAspectRatio")}
                    disabled={isAspectRatioDisabled}
                    value={selectedGallerySettings.aspectRatio}
                    onChange={(ratio) =>
                      setSelectedGallerySettings((prev) => ({
                        ...prev,
                        aspectRatio: ratio,
                      }))
                    }
                    options={[
                      { value: "16/9", label: "16:9" },
                      { value: "4/3", label: "4:3" },
                      { value: "3/2", label: "3:2" },
                      { value: "1/1", label: "1:1" },
                    ]}
                    className="w-full justify-between font-mono"
                  />
                  <p className="mt-1.5 cms-text-meta text-slate-500">
                    {isAspectRatioDisabled
                      ? t("aspectRatioDisabledHelp")
                      : t("aspectRatioActiveHelp")}
                  </p>
                </div>
              );
            })()}

            {/* Caption Position */}
            <FormField
              label={t("captionVisibility")}
              labelVariant="admin"
              labelClassName="font-semibold"
              description={t("captionHelp")}
            >
              <NativeSelect
                value={selectedGallerySettings.captionPosition}
                onChange={(e) =>
                  setSelectedGallerySettings((prev) => ({
                    ...prev,
                    captionPosition: e.target.value as
                      | "both"
                      | "lightbox"
                      | "hidden",
                  }))
                }
                size="sm"
                variant="admin"
              >
                <option value="both">{t("captionBoth")}</option>
                <option value="lightbox">{t("captionLightbox")}</option>
                <option value="hidden">{t("captionHidden")}</option>
              </NativeSelect>
            </FormField>
          </div>

          {/* Lightbox Thumbnail Strip */}
          <div className="pt-2 border-t border-slate-800/70">
            <div className="flex items-center justify-between gap-4 rounded-admin-card border border-admin-border bg-admin-surface-subtle p-3.5">
              <div>
                <Label
                  htmlFor={showThumbnailsId}
                  variant="admin"
                  className="text-xs font-semibold text-white cursor-pointer"
                >
                  {t("showThumbnailStrip")}
                </Label>
                <div className="cms-text-meta mt-0.5">
                  {t("showThumbnailStripHelp")}
                </div>
              </div>
              <Switch
                id={showThumbnailsId}
                checked={selectedGallerySettings.showThumbnails}
                onCheckedChange={(checked) =>
                  setSelectedGallerySettings((prev) => ({
                    ...prev,
                    showThumbnails: checked,
                  }))
                }
              />
            </div>
          </div>
        </div>
      </Card>

      {/* Card: SEO & Page Title Suffix */}
      <Card variant="admin" className="p-6">
        <div className="flex items-start gap-3 mb-5 pb-4 border-b border-slate-800/80">
          <div className="w-9 h-9 rounded-xl bg-sky-500/10 border border-sky-500/20 flex items-center justify-center text-sky-400 shrink-0">
            <FileText className="cms-icon-md" />
          </div>
          <div>
            <h2 className="text-base font-semibold text-white">
              {t("seoTitleConfigTitle")}
            </h2>
            <p className="mt-0.5 text-xs text-slate-400 leading-relaxed">
              {t("seoTitleConfigDesc")}
            </p>
          </div>
        </div>

        <div className="space-y-3 max-w-xl">
          <div className="space-y-1.5">
            <Label
              htmlFor={titleSuffixId}
              variant="admin"
              className="text-xs font-semibold text-slate-200"
            >
              {t("titleSuffixLabel")}
            </Label>
            <Input
              id={titleSuffixId}
              type="text"
              variant="admin"
              size="sm"
              value={selectedTitleSuffix}
              onChange={(e) => setSelectedTitleSuffix(e.target.value)}
              placeholder={t("titleSuffixPlaceholder")}
              className="font-mono"
            />
            <p className="cms-text-meta text-slate-500 leading-relaxed">
              {t("titleSuffixHelp")}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 rounded-lg border border-slate-800/80 bg-slate-950/60 px-3 py-2 text-xs">
            <span className="text-slate-400">{t("titleSuffixPreview")}:</span>
            <span className="font-mono text-sky-300">
              Strandvillan{selectedTitleSuffix}
            </span>
          </div>
        </div>
      </Card>

      {/* Bottom Save Action */}
      <div className="flex items-center justify-end pt-2 pb-4">
        <Button
          type="submit"
          variant="adminPrimary"
          size="default"
          disabled={isSaving}
        >
          {savedSuccess ? (
            <>
              <Check className="cms-icon-md" />
              <span>{tCommon("saved")}</span>
            </>
          ) : (
            <>
              <Save className="cms-icon-md" />
              <span>{isSaving ? tCommon("saving") : t("saveSettings")}</span>
            </>
          )}
        </Button>
      </div>
      </form>

      {/* Independent AI Translation Settings Card (outside outer form) */}
      <AiTranslationSettingsCard />
    </div>
  );
}
