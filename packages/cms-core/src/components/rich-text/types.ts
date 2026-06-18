import { DefaultLanguageUrlPrefix } from "@cms/types/settings";
import { PageLinkMap } from "./link-types";

export type TextFieldVariant = "singleline" | "multiline" | "richtext";

export type RichTextToolbarAction =
  | "h2"
  | "h3"
  | "h4"
  | "bold"
  | "italic"
  | "underline"
  | "strike"
  | "bulletList"
  | "orderedList"
  | "blockquote"
  | "horizontalRule"
  | "link"
  | "clearMarks"
  | "html";

export type RichTextToolbarPreset = "minimal" | "standard" | "full";

export type RichTextToolbarConfig =
  | RichTextToolbarPreset
  | RichTextToolbarAction[];

export interface RichTextEditorProps {
  content: string;
  onChange?: (html: string) => void;
  toolbar?: RichTextToolbarConfig;
  placeholder?: string;
  className?: string;
  editable?: boolean;
  onOpenLinkDialog?: () => void;
  adminLanguage?: "sv" | "en";
  editorLocale?: string;
  locale?: string;
  pageLinkMap?: PageLinkMap;
}

export interface RichTextRendererProps {
  content?: string | null;
  className?: string;
  fallbackToPageTitle?: boolean;
  pageLinkMap?: PageLinkMap;
  defaultLanguage?: string;
  urlPrefixMode?: DefaultLanguageUrlPrefix;
}
