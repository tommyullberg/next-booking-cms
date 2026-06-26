"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { Check, ChevronDown, Globe, Home } from "lucide-react";
import { getLanguageMeta } from "@cms/constants/languages";
import { DEFAULT_LANGUAGE_SWITCHER_SETTINGS } from "@cms/types/settings";
import {
  DEFAULT_LANGUAGE_URL_PREFIX,
  DEFAULT_SITE_LANGUAGE,
} from "@cms/constants/languages";
import { getPageUrl } from "@cms/utils/url";
import { resolvePageLinkUrl } from "@cms/components/rich-text/link-resolver";
import { PageLinkMap } from "@cms/components/rich-text/link-types";
import { cn } from "@cms/utils/cn";
import { FlagIcon } from "./ui/flag-icon";
import { useCMSPageOptional } from "./fields/provider";
import { CMSPageData } from "./fields/types";

export interface LanguageSwitcherOption {
  locale: string;
  shortLabel: string;
  nativeName: string;
  href: string;
  isCurrent: boolean;
  isHomeFallback: boolean;
  tooltip?: string;
}

export type MobileLanguageLabelMode = "full" | "3-char" | "2-char" | "flag-only";

export function getMobileLanguageLabelMode(optionCount: number): MobileLanguageLabelMode {
  if (optionCount <= 2) return "full";
  if (optionCount === 3) return "3-char";
  if (optionCount === 4) return "2-char";
  return "flag-only";
}

export function formatMobileLanguageLabel(
  option: Pick<LanguageSwitcherOption, "nativeName" | "shortLabel">,
  mode: MobileLanguageLabelMode
): string | null {
  switch (mode) {
    case "full":
      return option.nativeName;
    case "3-char":
      return option.nativeName.slice(0, 3);
    case "2-char":
      return option.shortLabel;
    case "flag-only":
      return null;
  }
}

export interface LanguageSwitcherModel {
  shouldRender: boolean;
  isSingleOption: boolean;
  currentOption: LanguageSwitcherOption | null;
  options: LanguageSwitcherOption[];
  ariaLabel: string;
  mobileHeading: string;
  homeFallbackBadge: string;
  singleOptionTooltip?: string;
}

const SWITCHER_COPY: Record<
  string,
  {
    ariaLabel: string;
    mobileHeading: string;
    homeFallbackBadge: string;
    homeFallbackTooltip: (nativeName: string) => string;
    singleOptionTooltip: (nativeName: string) => string;
  }
> = {
  sv: {
    ariaLabel: "Välj språk",
    mobileHeading: "Språk",
    homeFallbackBadge: "Start",
    homeFallbackTooltip: (name) =>
      `Denna sida finns inte på ${name} – öppnar startsidan`,
    singleOptionTooltip: (name) =>
      `Denna sida är endast tillgänglig på ${name}`,
  },
  en: {
    ariaLabel: "Select language",
    mobileHeading: "Language",
    homeFallbackBadge: "Home",
    homeFallbackTooltip: (name) =>
      `This page is not available in ${name} – opens the homepage`,
    singleOptionTooltip: (name) =>
      `This page is only available in ${name}`,
  },
  de: {
    ariaLabel: "Sprache wählen",
    mobileHeading: "Sprache",
    homeFallbackBadge: "Start",
    homeFallbackTooltip: (name) =>
      `Diese Seite ist nicht auf ${name} verfügbar – öffnet die Startseite`,
    singleOptionTooltip: (name) =>
      `Diese Seite ist nur auf ${name} verfügbar`,
  },
  fi: {
    ariaLabel: "Valitse kieli",
    mobileHeading: "Kieli",
    homeFallbackBadge: "Alku",
    homeFallbackTooltip: (name) =>
      `Tätä sivua ei ole saatavilla kielellä ${name} – avaa etusivun`,
    singleOptionTooltip: (name) =>
      `Tämä sivu on saatavilla vain kielellä ${name}`,
  },
  no: {
    ariaLabel: "Velg språk",
    mobileHeading: "Språk",
    homeFallbackBadge: "Start",
    homeFallbackTooltip: (name) =>
      `Denne siden er ikke tilgjengelig på ${name} – åpner forsiden`,
    singleOptionTooltip: (name) =>
      `Denne siden er bare tilgjengelig på ${name}`,
  },
  da: {
    ariaLabel: "Vælg sprog",
    mobileHeading: "Sprog",
    homeFallbackBadge: "Start",
    homeFallbackTooltip: (name) =>
      `Denne side findes ikke på ${name} – åbner forsiden`,
    singleOptionTooltip: (name) =>
      `Denne side er kun tilgængelig på ${name}`,
  },
};

function getSwitcherCopy(locale: string) {
  const norm = (locale || "en").toLowerCase().trim();
  return SWITCHER_COPY[norm] || SWITCHER_COPY.en;
}

/**
 * Pure helper computing the visitor language switcher options and visibility
 * strictly following site and per-page CMS language rules.
 */
export function buildLanguageSwitcherModel(input: {
  page: CMSPageData;
  pageLinkMap?: PageLinkMap | null;
}): LanguageSwitcherModel {
  const { page, pageLinkMap } = input;
  const ctx = page.language_context;
  const defaultLanguage = (
    ctx?.defaultLanguage || DEFAULT_SITE_LANGUAGE
  ).toLowerCase();
  const urlPrefixMode = ctx?.urlPrefixMode || DEFAULT_LANGUAGE_URL_PREFIX;
  const currentLocale = (
    ctx?.currentLocale ||
    page.current_locale ||
    defaultLanguage
  ).toLowerCase();
  const switcherSettings =
    ctx?.switcherSettings || DEFAULT_LANGUAGE_SWITCHER_SETTINGS;
  const copy = getSwitcherCopy(currentLocale);

  const siteActiveLanguages = Array.from(
    new Set(
      (ctx?.siteActiveLanguages || [])
        .map((l) => String(l).toLowerCase().trim())
        .filter(Boolean)
    )
  );

  // Hard rule: never display a switcher when the entire site uses 1 language (or none).
  if (siteActiveLanguages.length <= 1) {
    return {
      shouldRender: false,
      isSingleOption: false,
      currentOption: null,
      options: [],
      ariaLabel: copy.ariaLabel,
      mobileHeading: copy.mobileHeading,
      homeFallbackBadge: copy.homeFallbackBadge,
    };
  }

  const pageActiveLanguages =
    Array.isArray(page.active_languages) && page.active_languages.length > 0
      ? Array.from(
          new Set(
            page.active_languages
              .map((l) => String(l).toLowerCase().trim())
              .filter(Boolean)
          )
        )
      : siteActiveLanguages;

  const options: LanguageSwitcherOption[] = [];

  for (const loc of siteActiveLanguages) {
    const meta = getLanguageMeta(loc);
    const isActiveOnPage = pageActiveLanguages.includes(loc);

    if (isActiveOnPage) {
      const href = getPageUrl({
        page: {
          id: Number(page.id),
          slug: page.slug,
          slug_mode: page.slug_mode || "same",
          translations: page.translations,
        },
        locale: loc,
        defaultLanguage,
        urlPrefixMode,
      });

      options.push({
        locale: loc,
        shortLabel: loc.toUpperCase(),
        nativeName: meta.nativeName,
        href,
        isCurrent: loc === currentLocale,
        isHomeFallback: false,
      });
    } else if (switcherSettings.unavailablePageBehavior === "home-fallback") {
      let homeHref: string | null = null;
      if (pageLinkMap?.[1001] || pageLinkMap?.["1001"]) {
        homeHref = resolvePageLinkUrl({
          pageId: 1001,
          locale: loc,
          pageLinkMap,
          defaultLanguage,
          urlPrefixMode,
        });
      } else {
        homeHref = getPageUrl({
          page: { id: 1001, slug: "", slug_mode: "same" },
          locale: loc,
          defaultLanguage,
          urlPrefixMode,
        });
      }

      if (!homeHref) {
        continue;
      }

      options.push({
        locale: loc,
        shortLabel: loc.toUpperCase(),
        nativeName: meta.nativeName,
        href: homeHref,
        isCurrent: loc === currentLocale,
        isHomeFallback: true,
        tooltip: copy.homeFallbackTooltip(meta.nativeName),
      });
    }
  }

  if (options.length === 0) {
    return {
      shouldRender: false,
      isSingleOption: false,
      currentOption: null,
      options: [],
      ariaLabel: copy.ariaLabel,
      mobileHeading: copy.mobileHeading,
      homeFallbackBadge: copy.homeFallbackBadge,
    };
  }

  const currentOption =
    options.find((opt) => opt.isCurrent) || options[0];
  const isSingleOption = options.length === 1;
  const shouldRender =
    options.length >= 2 ||
    (isSingleOption && switcherSettings.showWhenSinglePageLanguage);

  return {
    shouldRender,
    isSingleOption,
    currentOption,
    options,
    ariaLabel: copy.ariaLabel,
    mobileHeading: copy.mobileHeading,
    homeFallbackBadge: copy.homeFallbackBadge,
    singleOptionTooltip: isSingleOption
      ? copy.singleOptionTooltip(currentOption.nativeName)
      : undefined,
  };
}

export interface PublicLanguageSwitcherProps {
  page: CMSPageData;
  variant?: "dropdown" | "mobile";
  onNavigate?: () => void;
  className?: string;
}

/**
 * Shared public language switcher for site headers (compact Globe + code dropdown)
 * and mobile menus (flag + native name buttons).
 */
export function PublicLanguageSwitcher({
  page,
  variant = "dropdown",
  onNavigate,
  className,
}: PublicLanguageSwitcherProps) {
  const cmsContext = useCMSPageOptional();
  const [isOpen, setIsOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  const pageLinkMap =
    cmsContext?.pageLinkMap ||
    ((page as { page_link_map?: PageLinkMap }).page_link_map ?? null);

  const model = useMemo(
    () => buildLanguageSwitcherModel({ page, pageLinkMap }),
    [page, pageLinkMap]
  );

  useEffect(() => {
    if (!isOpen) return;

    const handleClickOutside = (e: MouseEvent | TouchEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(e.target as Node)
      ) {
        setIsOpen(false);
      }
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setIsOpen(false);
      }
    };

    document.addEventListener("mousedown", handleClickOutside);
    document.addEventListener("touchstart", handleClickOutside);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("touchstart", handleClickOutside);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [isOpen]);

  if (!model.shouldRender || !model.currentOption) {
    return null;
  }

  if (variant === "mobile") {
    const labelMode = getMobileLanguageLabelMode(model.options.length);
    const padClass = labelMode === "full" ? "px-2.5 py-1.5" : "px-2 py-1.5";

    return (
      <div
        className={cn(
          "pt-2 mt-1.5 border-t border-slate-300/80 dark:border-slate-700/80 px-3 py-1.5 space-y-2",
          className
        )}
      >
        <span className="block text-xs font-medium text-slate-600 dark:text-slate-400">
          {model.mobileHeading}
        </span>

        <div className="flex flex-wrap items-center gap-1.5">
          {model.options.map((opt) => {
            const labelText = formatMobileLanguageLabel(opt, labelMode);
            const accessibleLabel = opt.tooltip || opt.nativeName;

            if (model.isSingleOption) {
              return (
                <span
                  key={opt.locale}
                  title={model.singleOptionTooltip || accessibleLabel}
                  aria-label={model.singleOptionTooltip || accessibleLabel}
                  className={cn(
                    "inline-flex items-center gap-1.5 rounded-lg border border-sky-600/40 bg-sky-500/10 text-xs font-semibold text-sky-900 dark:border-sky-500/40 dark:bg-sky-500/15 dark:text-sky-200",
                    padClass
                  )}
                >
                  <FlagIcon code={opt.locale} size="sm" />
                  {labelText && <span>{labelText}</span>}
                </span>
              );
            }

            return (
              <Link
                key={opt.locale}
                href={opt.href}
                title={accessibleLabel}
                aria-label={accessibleLabel}
                aria-current={opt.isCurrent ? "true" : undefined}
                onClick={() => onNavigate?.()}
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-lg border text-xs transition",
                  padClass,
                  opt.isCurrent
                    ? "border-sky-600/50 bg-sky-500/15 font-semibold text-sky-950 dark:border-sky-500/60 dark:bg-sky-500/20 dark:text-sky-100"
                    : "border-slate-300 bg-white text-slate-800 hover:bg-slate-200/70 dark:border-slate-700 dark:bg-slate-800/80 dark:text-slate-200 dark:hover:bg-slate-800"
                )}
              >
                <FlagIcon code={opt.locale} size="sm" />
                {labelText && <span>{labelText}</span>}
                {opt.isHomeFallback && (
                  <Home
                    className="w-3 h-3 text-amber-600 dark:text-amber-400 shrink-0"
                    aria-hidden="true"
                  />
                )}
              </Link>
            );
          })}
        </div>
      </div>
    );
  }

  // Variant: "dropdown" (Alt 1 compact Globe + language code)
  if (model.isSingleOption) {
    return (
      <div className={cn("relative", className)}>
        <span
          title={model.singleOptionTooltip}
          aria-label={model.singleOptionTooltip}
          className="inline-flex items-center gap-1.5 rounded-xl border border-neutral-300 dark:border-slate-700 bg-neutral-50/80 dark:bg-slate-900/80 px-2.5 py-1.5 text-xs font-semibold text-neutral-700 dark:text-slate-300 select-none"
        >
          <Globe className="w-3.5 h-3.5 opacity-70 shrink-0" />
          <span>{model.currentOption.shortLabel}</span>
        </span>
      </div>
    );
  }

  return (
    <div ref={containerRef} className={cn("relative", className)}>
      <button
        type="button"
        onClick={() => setIsOpen((prev) => !prev)}
        aria-expanded={isOpen}
        aria-haspopup="menu"
        aria-label={`${model.ariaLabel}: ${model.currentOption.nativeName}`}
        className="inline-flex items-center gap-1.5 rounded-xl border border-neutral-300 dark:border-slate-700 bg-neutral-50 dark:bg-slate-900 px-2.5 py-1.5 text-xs font-semibold text-foreground shadow-xs hover:bg-white dark:hover:bg-slate-800 transition cursor-pointer"
      >
        <Globe className="w-3.5 h-3.5 opacity-75 shrink-0" />
        <span>{model.currentOption.shortLabel}</span>
        <ChevronDown
          className={cn(
            "w-3 h-3 opacity-65 transition-transform shrink-0",
            isOpen && "rotate-180"
          )}
        />
      </button>

      {isOpen && (
        <div
          role="menu"
          aria-label={model.ariaLabel}
          className="absolute right-0 top-full mt-1.5 z-50 min-w-[196px] rounded-xl border border-neutral-300 dark:border-slate-700 bg-white dark:bg-slate-900 p-1.5 shadow-xl"
        >
          {model.options.map((opt) => (
            <Link
              key={opt.locale}
              href={opt.href}
              role="menuitem"
              title={opt.tooltip}
              aria-current={opt.isCurrent ? "true" : undefined}
              onClick={() => {
                setIsOpen(false);
                onNavigate?.();
              }}
              className={cn(
                "w-full flex items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-xs transition",
                opt.isCurrent
                  ? "bg-sky-50 text-sky-900 font-semibold dark:bg-sky-500/15 dark:text-sky-200"
                  : "text-neutral-800 dark:text-slate-200 hover:bg-neutral-100 dark:hover:bg-slate-800/80"
              )}
            >
              <span className="flex items-center gap-2 min-w-0">
                <FlagIcon code={opt.locale} size="sm" />
                <span className="truncate">{opt.nativeName}</span>
              </span>
              <span className="flex items-center gap-1 shrink-0">
                {opt.isHomeFallback && (
                  <span className="inline-flex items-center gap-0.5 rounded bg-amber-100 dark:bg-amber-500/15 px-1.5 py-0.5 text-[9px] font-medium text-amber-800 dark:text-amber-300">
                    <Home className="w-2.5 h-2.5" aria-hidden="true" />
                    <span>{model.homeFallbackBadge}</span>
                  </span>
                )}
                {opt.isCurrent && (
                  <Check
                    className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400"
                    aria-hidden="true"
                  />
                )}
              </span>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
