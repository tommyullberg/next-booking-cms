"use client";

import React, { createContext, useContext, useMemo } from "react";
import { CMSGalleryItem, CMSPageData, CMSPageField } from "./types";
import {
  DEFAULT_GALLERY_SETTINGS,
  GallerySettings,
  DefaultLanguageUrlPrefix,
} from "@cms/types/settings";
import { PageLinkMap } from "@cms/components/rich-text/link-types";
import { resolvePageLinkUrl } from "@cms/components/rich-text/link-resolver";
import { DEFAULT_SITE_LANGUAGE } from "@cms/constants/languages";
import { PublicIntlProvider } from "@cms/i18n/public/provider";

export interface CMSPageUrlConfig {
  defaultLanguage?: string;
  urlPrefixMode?: DefaultLanguageUrlPrefix;
}

export interface CMSPageContextValue {
  page: CMSPageData;
  locale: string;
  gallerySettings: GallerySettings;
  pageLinkMap?: PageLinkMap;
  urlConfig?: CMSPageUrlConfig;
  resolveInternalPageUrl: (
    pageId: number | string,
    targetLocale?: string
  ) => string | null;
  getField: (
    nbr: number,
    fieldType: "TEXT" | "IMAGE" | "NAVIGATION" | "GALLERY"
  ) => CMSPageField | undefined;
  getGalleryItems: (nbr: number) => CMSGalleryItem[];
  getLocalizedContent: (field?: CMSPageField) => string | null;
  getLocalizedPageTitle: () => string;
}

const CMSPageContext = createContext<CMSPageContextValue | null>(null);

export interface CMSPageProviderProps {
  page: CMSPageData;
  locale?: string;
  pageLinkMap?: PageLinkMap;
  urlConfig?: CMSPageUrlConfig;
  children: React.ReactNode;
}

export function CMSPageProvider({
  page,
  locale = "sv",
  pageLinkMap: propPageLinkMap,
  urlConfig,
  children,
}: CMSPageProviderProps) {
  const value = useMemo<CMSPageContextValue>(() => {
    // Resolve pageLinkMap from props or attached page_link_map property on page data
    const effectivePageLinkMap: PageLinkMap | undefined =
      propPageLinkMap || (page as any).page_link_map;

    const effectiveUrlConfig: CMSPageUrlConfig | undefined =
      urlConfig ||
      (page.language_context
        ? {
            defaultLanguage: page.language_context.defaultLanguage,
            urlPrefixMode: page.language_context.urlPrefixMode,
          }
        : undefined);

    const resolveInternalPageUrl = (
      pageId: number | string,
      targetLocale?: string
    ): string | null => {
      return resolvePageLinkUrl({
        pageId,
        locale: targetLocale || locale,
        pageLinkMap: effectivePageLinkMap,
        defaultLanguage: effectiveUrlConfig?.defaultLanguage,
        urlPrefixMode: effectiveUrlConfig?.urlPrefixMode,
      });
    };

    const fieldsMap = new Map<string, CMSPageField>();
    for (const f of page.page_fields || []) {
      fieldsMap.set(`${f.nbr}:${f.field_type}`, f);
    }

    const galleriesMap = new Map<number, CMSGalleryItem[]>();
    for (const g of page.galleries || []) {
      const numNbr = Number(g.nbr) || 1;
      const list = galleriesMap.get(numNbr) || [];
      list.push(g);
      galleriesMap.set(numNbr, list);
    }
    for (const [k, list] of galleriesMap.entries()) {
      galleriesMap.set(
        k,
        [...list].sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0))
      );
    }

    const getField = (
      nbr: number,
      fieldType: "TEXT" | "IMAGE" | "NAVIGATION" | "GALLERY"
    ): CMSPageField | undefined => {
      return fieldsMap.get(`${nbr}:${fieldType}`);
    };

    const getGalleryItems = (nbr: number): CMSGalleryItem[] => {
      return galleriesMap.get(Number(nbr) || 1) || [];
    };

    const getLocalizedContent = (field?: CMSPageField): string | null => {
      if (!field) return null;
      const targetLocale = (locale || "sv").toLowerCase();
      const defLang = (
        effectiveUrlConfig?.defaultLanguage || DEFAULT_SITE_LANGUAGE
      ).toLowerCase();

      if (field.translations && field.translations.length > 0) {
        const translation = field.translations.find(
          (t) => t.locale.toLowerCase() === targetLocale
        );
        if (translation && translation.content !== null && translation.content !== undefined) {
          return translation.content;
        }
      }

      // Fall back to field.content ONLY when requesting the default language.
      // Never silently fall back to default or unrelated language content for non-default locales.
      if (targetLocale === defLang) {
        return field.content ?? null;
      }

      return null;
    };

    const getLocalizedPageTitle = (): string => {
      if (!page.translations || page.translations.length === 0) {
        return page.page_title;
      }
      const translation = page.translations.find((t) => t.locale.toLowerCase() === locale.toLowerCase());
      return translation?.page_title || page.page_title;
    };

    const gallerySettings: GallerySettings = {
      ...DEFAULT_GALLERY_SETTINGS,
      ...(page.gallery_settings || {}),
    };

    return {
      page,
      locale,
      gallerySettings,
      pageLinkMap: effectivePageLinkMap,
      urlConfig: effectiveUrlConfig,
      resolveInternalPageUrl,
      getField,
      getGalleryItems,
      getLocalizedContent,
      getLocalizedPageTitle,
    };
  }, [page, locale, propPageLinkMap, urlConfig]);

  return (
    <CMSPageContext.Provider value={value}>
      <PublicIntlProvider locale={locale}>{children}</PublicIntlProvider>
    </CMSPageContext.Provider>
  );
}

export function useCMSPage(): CMSPageContextValue {
  const context = useContext(CMSPageContext);
  if (!context) {
    throw new Error("useCMSPage must be used within a <CMSPageProvider>");
  }
  return context;
}

export function useCMSPageOptional(): CMSPageContextValue | null {
  return useContext(CMSPageContext);
}
