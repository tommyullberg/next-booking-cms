"use client";

import React from "react";
import { useSession } from "next-auth/react";
import { useCMSPage } from "./provider";
import { useEditorStore } from "@cms/state/editor-store";
import { CMSPageField } from "./types";
import {
  TextFieldVariant,
  RichTextToolbarConfig,
} from "@cms/components/rich-text/types";
import { RichTextRenderer } from "@cms/components/rich-text/rich-text-renderer";

export interface CMSTextFieldProps {
  nbr: number;
  as?: React.ElementType;
  className?: string;
  variant?: TextFieldVariant;
  toolbar?: RichTextToolbarConfig;
  rows?: number;
  label?: string;
  fallbackToPageTitle?: boolean;
  children?: (content: string, field: CMSPageField) => React.ReactNode;
}

export function CMSTextField({
  nbr,
  as: Component = "div",
  className = "",
  variant,
  toolbar,
  rows,
  label,
  fallbackToPageTitle = false,
  children,
}: CMSTextFieldProps) {
  const { data: session } = useSession();
  const isAdmin = Boolean(session?.user);
  const { page, locale, urlConfig, getField, getLocalizedContent, getLocalizedPageTitle } =
    useCMSPage();
  const { mode, setSelectedField, openModal, adminLanguage } = useEditorStore();
  const isSv = adminLanguage === "sv";

  const field = getField(nbr, "TEXT");
  const rawContent = getLocalizedContent(field);
  const content =
    rawContent || (fallbackToPageTitle ? getLocalizedPageTitle() : null);

  const isEditing = isAdmin && mode === "text";

  // Central resolution of label:
  // If label is missing, empty or whitespace-only, fallback is `Text #{nbr}` for on-page badge.
  // The trimmed label (if present) is stored for administrative metadata and modal title.
  const trimmedLabel =
    typeof label === "string" && label.trim().length > 0
      ? label.trim()
      : undefined;
  const onPageBadgeLabel = trimmedLabel || `Text #${nbr}`;

  // If data is empty and not editing, return null per specification
  if (!content && !isEditing) {
    return null;
  }

  // Consistent resolution of variant, toolbar, and rows: template props take precedence,
  // falling back to field-level metadata if present, then to standard defaults.
  const effectiveVariant: TextFieldVariant =
    variant ?? (field?.variant as TextFieldVariant) ?? "singleline";
  const effectiveToolbar: RichTextToolbarConfig =
    toolbar ?? (field?.toolbar as RichTextToolbarConfig) ?? "standard";
  const effectiveRows: number =
    rows ?? field?.rows ?? (effectiveVariant === "multiline" ? 3 : 1);

  const handleClick = (e: React.MouseEvent) => {
    if (isEditing) {
      e.preventDefault();
      e.stopPropagation();
      const transMap: Record<string, string> = {};
      if (field?.translations && Array.isArray(field.translations)) {
        field.translations.forEach((t) => {
          if (t.locale) {
            transMap[t.locale.toLowerCase()] = t.content || "";
          }
        });
      }
      const defLang = (urlConfig?.defaultLanguage || "sv").toLowerCase();
      if (field?.content && !transMap[defLang]) {
        transMap[defLang] = field.content;
      }
      const pageLocale = (locale || defLang).toLowerCase();
      const currentLocaleContent =
        transMap[pageLocale] !== undefined
          ? transMap[pageLocale]
          : pageLocale === defLang
            ? field?.content ?? content ?? ""
            : "";

      setSelectedField({
        fieldId: field?.id,
        pageId: page.id,
        nbr,
        fieldType: "TEXT",
        content: currentLocaleContent,
        translations: transMap,
        textType: field?.type ?? "plain",
        variant: effectiveVariant,
        rows: effectiveRows,
        toolbar: effectiveToolbar,
        classNames: field?.class_names ?? "",
        locale,
        label: trimmedLabel,
      });
      openModal();
    }
  };

  const emptyPlaceholder = isSv
    ? `[Tomt textfält #${nbr}]`
    : `[Empty text field #${nbr}]`;
  const displayContent = content || (isEditing ? emptyPlaceholder : "");

  const combinedClasses = [
    field?.class_names,
    className,
    isEditing
      ? "relative cursor-pointer outline-dashed outline-2 outline-sky-500 rounded p-1 hover:bg-sky-500/10"
      : "",
  ]
    .filter(Boolean)
    .join(" ");

  const renderBadge = () => {
    if (!isEditing) return null;
    return (
      <span
        aria-hidden="true"
        className="pointer-events-none absolute -top-2.5 left-2 z-10 select-none rounded bg-sky-600 px-1.5 py-0.5 text-[9px] font-mono font-medium leading-none text-white shadow-sm uppercase tracking-wide"
      >
        {onPageBadgeLabel}
      </span>
    );
  };

  // Security & rendering policy:
  // Richtext fields contain HTML and must ALWAYS route through RichTextRenderer
  // to ensure HTML sanitization, secure link rendering (rel="noopener noreferrer"),
  // and scoped typography (.cms-rich-text). Custom children cannot bypass RichTextRenderer.
  if (effectiveVariant === "richtext") {
    return (
      <Component
        onClick={isEditing ? handleClick : undefined}
        className={combinedClasses || undefined}
      >
        {renderBadge()}
        <RichTextRenderer content={displayContent} />
      </Component>
    );
  }

  // For singleline and multiline fields, preserve legitimate existing custom children use cases
  if (typeof children === "function" && field) {
    return (
      <div
        onClick={isEditing ? handleClick : undefined}
        className={
          isEditing
            ? "relative cursor-pointer outline-dashed outline-2 outline-sky-500 rounded p-1 hover:bg-sky-500/10"
            : undefined
        }
      >
        {renderBadge()}
        {children(displayContent, field)}
      </div>
    );
  }

  return (
    <Component
      onClick={isEditing ? handleClick : undefined}
      className={combinedClasses || undefined}
    >
      {renderBadge()}
      {displayContent}
    </Component>
  );
}
