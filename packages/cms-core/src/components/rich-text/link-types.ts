import { DefaultLanguageUrlPrefix } from "@cms/types/settings";

export interface PageLinkItem {
  id: number;
  slug: string;
  slug_mode: "same" | "separate" | string;
  active_languages: string[];
  status: string;
  page_title: string;
  link_description?: string | null;
  translations?: Array<{
    locale: string;
    slug?: string | null;
    page_title?: string;
    link_description?: string | null;
  }> | null;
}

export type PageLinkMap = Record<string | number, PageLinkItem>;

export type SmartLinkType = "page" | "url" | "email" | "phone";

export interface SmartLinkData {
  href: string;
  text: string;
  linkType: SmartLinkType;
  target?: "_blank" | "_self";
  pageId?: number | string;
  pageLocale?: string;
}

export interface ResolvePageLinkUrlOptions {
  pageId: number | string;
  locale?: string;
  pageLinkMap?: PageLinkMap | null;
  defaultLanguage?: string;
  urlPrefixMode?: DefaultLanguageUrlPrefix;
}
