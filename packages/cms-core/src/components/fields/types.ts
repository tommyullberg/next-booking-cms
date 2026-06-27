import {
  DefaultLanguageUrlPrefix,
  GallerySettings,
  LanguageSwitcherSettings,
} from "@cms/types/settings";
import { TextFieldVariant, RichTextToolbarConfig } from "../rich-text/types";

export interface CMSNavigationLink {
  id: string;
  link_url: string;
  link_text: string;
  sort_order: number;
}

export interface CMSNavigation {
  id: string;
  name: string;
  type: string;
  navigation_links: CMSNavigationLink[];
}

export interface CMSImage {
  id: string;
  file_name: string;
  file_url: string;
}

export interface CMSGalleryItem {
  id: string;
  page_id?: number | null;
  object_id?: string | null;
  nbr: number;
  image_id: string;
  sort_order: number;
  caption?: string | null;
  translations?: Record<string, string> | any;
  image?: CMSImage | null;
}

export interface CMSFieldTranslation {
  locale: string;
  content: string;
}

export interface CMSPageField {
  id: string;
  page_id: number | string;
  nbr: number;
  field_type: "TEXT" | "IMAGE" | "NAVIGATION" | "GALLERY";
  class_names?: string | null;
  content?: string | null;
  // Text fields specific
  type?: string | null;
  variant?: TextFieldVariant | null;
  rows?: number | null;
  toolbar?: RichTextToolbarConfig | null;
  image_id?: string | null;
  image?: CMSImage | null;
  width?: number | null;
  height?: number | null;
  max_width?: number | null;
  max_height?: number | null;
  ratio?: string | null;
  navigation_id?: string | null;
  navigation?: CMSNavigation | null;
  translations?: CMSFieldTranslation[];
}

export interface CMSPageTranslation {
  locale: string;
  page_title: string;
  slug?: string | null;
  link_description?: string | null;
  meta_title?: string | null;
  meta_description?: string | null;
}

export interface CMSPageLanguageContext {
  currentLocale: string;
  defaultLanguage: string;
  urlPrefixMode: DefaultLanguageUrlPrefix;
  siteActiveLanguages: string[];
  switcherSettings: LanguageSwitcherSettings;
}

export interface CMSNavigationSectionLink {
  id: number;
  label: string;
  url: string;
  status: string;
  locale?: string;
  fallback_locale?: string | null;
}

export interface CMSNavigationSection {
  id: string;
  name: string;
  translations?: Record<string, string> | any;
  is_root: boolean;
  start_page_id?: number | null;
  start_page_url: string | null;
  fallback_locale?: string | null;
  items: CMSNavigationSectionLink[];
}

export interface CMSPageData {
  id: number | string;
  template_name: string;
  section_id?: string | null;
  section?: { id: string; name: string } | null;
  categories?: Array<{ id: string; name: string; category_type_id: string }>;
  navigation_sections?: CMSNavigationSection[];
  gallery_settings?: GallerySettings;
  language_context?: CMSPageLanguageContext;
  current_locale?: string;
  page_title: string;
  link_description?: string | null;
  meta_title?: string | null;
  meta_description?: string | null;
  slug: string;
  slug_mode?: string;
  status: string;
  active_languages?: string[] | null;
  page_fields: CMSPageField[];
  galleries?: CMSGalleryItem[];
  translations?: CMSPageTranslation[];
  objects?: any[];
}
