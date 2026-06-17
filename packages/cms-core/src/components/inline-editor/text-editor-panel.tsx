"use client";

import React from "react";
import { FlagIcon } from "@cms/components/ui";
import { LANGUAGE_META } from "@cms/constants/languages";
import {
  TextFieldVariant,
  RichTextToolbarConfig,
  PageLinkMap,
} from "@cms/components/rich-text";
import { RichTextEditor } from "@cms/components/rich-text/rich-text-editor";

export interface TextEditorPanelProps {
  locale: string;
  isPrimary?: boolean;
  value: string;
  onChange: (value: string) => void;
  variant?: TextFieldVariant;
  rows?: number;
  toolbar?: RichTextToolbarConfig;
  placeholder?: string;
  adminLanguage?: "sv" | "en";
  pageLinkMap?: PageLinkMap;
  availableLocales?: string[];
  onSelectLocale?: (locale: string) => void;
  availableSecondaryLocales?: string[];
  onSelectSecondaryLocale?: (locale: string) => void;
  className?: string;
}

export function TextEditorPanel({
  locale,
  isPrimary = false,
  value,
  onChange,
  variant = "singleline",
  rows = 3,
  toolbar = "standard",
  placeholder,
  adminLanguage = "en",
  pageLinkMap,
  availableLocales,
  onSelectLocale,
  availableSecondaryLocales = [],
  onSelectSecondaryLocale,
  className = "",
}: TextEditorPanelProps) {
  const normLocale = (locale || "sv").toLowerCase();
  const meta = LANGUAGE_META[normLocale] || {
    code: normLocale.toUpperCase(),
    flag: "🌐",
    label: normLocale.toUpperCase(),
  };

  const isSvAdmin = adminLanguage === "sv";
  const defaultPlaceholder =
    placeholder ||
    (isSvAdmin
      ? `Skriv innehåll på ${meta.label}...`
      : `Enter text in ${meta.label}...`);

  const selectableLocales =
    availableLocales && availableLocales.length > 0
      ? availableLocales
      : availableSecondaryLocales;
  const onSelect = onSelectLocale || onSelectSecondaryLocale;

  return (
    <div
      className={`flex flex-col rounded-xl border p-4 transition min-h-0 flex-1 ${
        isPrimary
          ? "border-sky-500/40 bg-slate-950/80 shadow-sm"
          : "border-slate-800 bg-slate-950/50"
      } ${className}`}
    >
      {/* Panel Header */}
      <div className="flex items-center justify-between gap-2 mb-3">
        <div className="flex items-center gap-2">
          <FlagIcon code={normLocale} size="sm" />
          <span className="rounded bg-slate-800 px-1.5 py-0.5 text-[10px] font-mono font-bold text-slate-300">
            {meta.code}
          </span>
          <span className="text-xs font-semibold text-slate-200">
            {meta.label}
          </span>
          {isPrimary && (
            <span className="text-[10px] uppercase font-bold tracking-wide text-sky-400 bg-sky-500/10 px-1.5 py-0.2 rounded border border-sky-500/20">
              {isSvAdmin ? "Primär" : "Primary"}
            </span>
          )}
        </div>

        {/* Language switcher dropdown (when multiple active languages exist) */}
        {selectableLocales.length > 1 && onSelect && (
          <div className="flex items-center gap-1.5 text-xs">
            <span className="text-[11px] text-slate-400">
              {isSvAdmin ? "Språk:" : "Language:"}
            </span>
            <select
              value={normLocale}
              onChange={(e) => onSelect(e.target.value)}
              className="rounded-md border border-slate-700 bg-slate-900 px-2 py-1 text-xs font-medium text-slate-200 focus:border-sky-500 focus:outline-none"
            >
              {selectableLocales.map((loc) => {
                const optMeta = LANGUAGE_META[loc] || {
                  code: loc.toUpperCase(),
                  label: loc.toUpperCase(),
                };
                return (
                  <option key={loc} value={loc}>
                    {optMeta.label} ({optMeta.code})
                  </option>
                );
              })}
            </select>
          </div>
        )}
      </div>

      {/* Editor Body by Variant */}
      <div className="flex-1 flex flex-col min-h-0">
        {variant === "singleline" ? (
          <input
            type="text"
            value={value}
            onChange={(e) => onChange(e.target.value)}
            placeholder={defaultPlaceholder}
            className="w-full rounded-lg border border-slate-800 bg-slate-900/90 px-3.5 py-2.5 text-sm text-slate-100 placeholder-slate-500 focus:border-sky-500 focus:outline-none transition shadow-inner"
          />
        ) : variant === "multiline" ? (
          <textarea
            rows={Math.max(rows, 3)}
            value={value}
            onChange={(e) => onChange(e.target.value)}
            placeholder={defaultPlaceholder}
            className="w-full flex-1 min-h-[140px] resize-y rounded-lg border border-slate-800 bg-slate-900/90 p-3.5 text-sm leading-relaxed text-slate-100 placeholder-slate-500 focus:border-sky-500 focus:outline-none transition shadow-inner overflow-y-auto"
          />
        ) : (
          <RichTextEditor
            content={value}
            onChange={onChange}
            toolbar={toolbar}
            placeholder={defaultPlaceholder}
            editorLocale={normLocale}
            adminLanguage={adminLanguage}
            pageLinkMap={pageLinkMap}
            className="flex-1 min-h-[220px]"
          />
        )}
      </div>
    </div>
  );
}
