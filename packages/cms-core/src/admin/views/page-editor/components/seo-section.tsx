"use client";

import React from "react";
import { useTranslations } from "next-intl";
import { Globe } from "lucide-react";
import { FlagIcon, Input, Label, Textarea } from "@cms/components/ui";
import {
  LANGUAGE_META,
  getLanguageMeta,
  SupportedLocale,
  AdminLanguage,
} from "@cms/constants/languages";
import {
  FieldLayoutMode,
  PageEditorFieldKey,
  PageEditorFieldLayouts,
  LocaleTranslationMap,
} from "../types";
import { CharacterCounter, getLanguageGridClass } from "../utils";
import { FieldLayoutToggle } from "./field-layout-toggle";
import { cn } from "@cms/utils/cn";
import {
  AiFieldSuggestionsPopover,
  AiFieldTranslateButton,
  AiTranslateMissingButton,
  type StructuredFieldTranslator,
} from "../../../components/ai-field-translator";

export interface SeoSectionProps {
  primaryMetaTitleId: string;
  primaryMetaDescId: string;
  defaultLanguage: SupportedLocale;
  adminLanguage?: AdminLanguage;
  fieldLayouts: PageEditorFieldLayouts;
  onLayoutChange: (field: PageEditorFieldKey, mode: FieldLayoutMode) => void;
  pageActiveLanguages: string[];
  secondaryActiveLocales: string[];
  primaryMetaTitle: string;
  setPrimaryMetaTitle: (val: string) => void;
  primaryMetaDesc: string;
  setPrimaryMetaDesc: (val: string) => void;
  translations: LocaleTranslationMap;
  updateTranslation: (
    locale: string,
    field: "metaTitle" | "metaDescription",
    value: string
  ) => void;
  titleSuffix?: string;
  aiEnabled?: boolean;
  translator?: StructuredFieldTranslator;
}

export function SeoSection({
  primaryMetaTitleId,
  primaryMetaDescId,
  defaultLanguage,
  adminLanguage = "en",
  fieldLayouts,
  onLayoutChange,
  pageActiveLanguages,
  secondaryActiveLocales,
  primaryMetaTitle,
  setPrimaryMetaTitle,
  primaryMetaDesc,
  setPrimaryMetaDesc,
  translations,
  updateTranslation,
  titleSuffix,
  aiEnabled = false,
  translator,
}: SeoSectionProps) {
  const t = useTranslations("pageEditor");

  const activeCount =
    (pageActiveLanguages.includes(defaultLanguage) ? 1 : 0) +
    secondaryActiveLocales.length;

  return (
    <div className="space-y-4 pt-2 border-t border-slate-800/70">
      <div className="flex items-center gap-2">
        <Globe className="cms-icon-md text-sky-400" />
        <h3 className="text-xs font-semibold text-slate-200">
          {t("seoSettings")}
        </h3>
      </div>

      {/* Meta-titel */}
      <div className="space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <Label
              htmlFor={primaryMetaTitleId}
              className="block text-xs font-medium text-slate-300"
            >
              {adminLanguage === "sv" ? "Meta-titel" : "Meta Title"}
            </Label>
            {titleSuffix && titleSuffix.trim() && (
              <span className="rounded bg-slate-900 border border-slate-800 px-1.5 py-0.5 text-[10px] font-mono text-slate-400">
                {adminLanguage === "sv" ? "Auto-suffix:" : "Auto suffix:"}{" "}
                <span className="text-sky-300">&quot;{titleSuffix}&quot;</span>
              </span>
            )}
          </div>
          <div className="flex items-center gap-2.5 flex-wrap justify-end">
            {(fieldLayouts.metaTitle === "stacked" || pageActiveLanguages.length < 2) && (
              <CharacterCounter current={primaryMetaTitle.length} limit={60} />
            )}
            {translator && secondaryActiveLocales.length > 0 && (
              <AiTranslateMissingButton
                aiEnabled={aiEnabled}
                sourceEmpty={!primaryMetaTitle.trim()}
                hasMissingTargets={secondaryActiveLocales.some(
                  (loc) => !(translations[loc]?.metaTitle || "").trim()
                )}
                sourceLang={defaultLanguage}
                adminLanguage={adminLanguage}
                isLoading={translator.batchLoadingGroup === "meta-title"}
                onClick={() =>
                  translator.translateMissing({
                    groupKey: "meta-title",
                    sourceText: primaryMetaTitle,
                    sourceLang: defaultLanguage,
                    targetLocales: secondaryActiveLocales,
                    fieldContext: "meta-title",
                    isEmpty: (loc) => !(translations[loc]?.metaTitle || "").trim(),
                    onApply: (loc, val) => updateTranslation(loc, "metaTitle", val),
                  })
                }
              />
            )}
            {pageActiveLanguages.length >= 2 && (
              <FieldLayoutToggle
                field="metaTitle"
                value={fieldLayouts.metaTitle}
                onChange={(mode) => onLayoutChange("metaTitle", mode)}
                adminLanguage={adminLanguage}
              />
            )}
          </div>
        </div>

        <div className={getLanguageGridClass(fieldLayouts.metaTitle, activeCount)}>
          {/* Primary Meta Title */}
          {pageActiveLanguages.includes(defaultLanguage) && (
            <div className="space-y-1">
              {fieldLayouts.metaTitle === "columns" && pageActiveLanguages.length >= 2 && (
                <div className="flex items-center justify-end pr-1">
                  <CharacterCounter current={primaryMetaTitle.length} limit={60} />
                </div>
              )}
              <div className="flex items-center rounded-xl border border-slate-800 bg-slate-950/90 overflow-hidden focus-within:border-sky-500 transition">
                <span className="flex items-center gap-2 px-3 py-2.5 text-xs font-medium text-slate-400 bg-slate-900/70 border-r border-slate-800 shrink-0 w-20">
                  <FlagIcon code={defaultLanguage} size="sm" />
                  <span className="cms-text-code">
                    {
                      (
                        LANGUAGE_META[defaultLanguage] ||
                        getLanguageMeta(defaultLanguage)
                      ).code
                    }
                  </span>
                </span>
                <Input
                  id={primaryMetaTitleId}
                  type="text"
                  value={primaryMetaTitle}
                  aria-label={`${adminLanguage === "sv" ? "Meta-titel" : "Meta Title"} – ${(LANGUAGE_META[defaultLanguage] || getLanguageMeta(defaultLanguage)).label}`}
                  onChange={(e) => setPrimaryMetaTitle(e.target.value)}
                  placeholder={
                    adminLanguage === "sv"
                      ? "Titel för sökmotorer och delning..."
                      : "Search engine title..."
                  }
                  className="h-auto border-0 bg-transparent px-3.5 py-2.5 text-xs text-white placeholder:text-slate-500 focus-visible:ring-0 focus-visible:ring-offset-0"
                />
              </div>
            </div>
          )}

          {/* Secondary Active Languages Meta Title */}
          {secondaryActiveLocales.map((loc) => {
            const meta = LANGUAGE_META[loc] || getLanguageMeta(loc);
            const val = translations[loc]?.metaTitle || "";
            const aiKey = `page:meta-title:${loc}`;
            return (
              <div key={loc} className="space-y-1">
                <div className="flex items-center justify-end pr-1">
                  <CharacterCounter current={val.length} limit={60} />
                </div>
                <div className="flex items-center rounded-xl border border-slate-800/80 bg-slate-950/60 overflow-hidden focus-within:border-sky-500 transition">
                  <span className="flex items-center gap-2 px-3 py-2 text-xs font-medium text-slate-400 bg-slate-900/50 border-r border-slate-800/80 shrink-0 w-20">
                    <FlagIcon code={loc} size="sm" />
                    <span className="cms-text-code">{meta.code}</span>
                  </span>
                  <Input
                    type="text"
                    value={val}
                    aria-label={`${adminLanguage === "sv" ? "Meta-titel" : "Meta Title"} – ${meta.label}`}
                    onChange={(e) =>
                      updateTranslation(loc, "metaTitle", e.target.value)
                    }
                    placeholder={
                      adminLanguage === "sv"
                        ? `Meta-titel på ${meta.label}...`
                        : `Meta title in ${meta.label}...`
                    }
                    className="h-auto flex-1 min-w-0 border-0 bg-transparent px-3.5 py-2 text-xs text-white placeholder:text-slate-500 focus-visible:ring-0 focus-visible:ring-offset-0"
                  />
                  {translator && (
                    <AiFieldTranslateButton
                      aiEnabled={aiEnabled}
                      sourceEmpty={!primaryMetaTitle.trim()}
                      sourceLang={defaultLanguage}
                      targetLang={loc}
                      adminLanguage={adminLanguage}
                      fieldLabel={meta.label}
                      isLoading={translator.loadingKey === aiKey}
                      isActive={translator.popover?.key === aiKey}
                      onClick={() => {
                        if (translator.popover?.key === aiKey) {
                          translator.dismissPopover();
                          return;
                        }
                        translator.translateSingle({
                          key: aiKey,
                          text: primaryMetaTitle,
                          sourceLang: defaultLanguage,
                          targetLang: loc,
                          fieldContext: "meta-title",
                        });
                      }}
                    />
                  )}
                </div>
                {translator && (
                  <AiFieldSuggestionsPopover
                    popover={translator.popover}
                    errorState={translator.errorState}
                    fieldKey={aiKey}
                    adminLanguage={adminLanguage}
                    multiline={false}
                    charLimit={60}
                    hasExistingValue={val.trim().length > 0}
                    onApply={(nextVal) => {
                      updateTranslation(loc, "metaTitle", nextVal);
                      translator.dismissPopover();
                    }}
                    onDismiss={translator.dismissPopover}
                    onRetry={(payload) => translator.translateSingle(payload)}
                  />
                )}
              </div>
            );
          })}
        </div>
        {translator?.batchFeedback["meta-title"] && (
          <p
            className={cn(
              "text-[11px]",
              translator.batchFeedback["meta-title"].type === "error"
                ? "text-rose-400"
                : "text-emerald-400"
            )}
          >
            {translator.batchFeedback["meta-title"].message}
          </p>
        )}
      </div>

      {/* Meta-beskrivning */}
      <div className="space-y-2.5 pt-2">
        <div className="flex items-center justify-between gap-2">
          <Label
            htmlFor={primaryMetaDescId}
            className="block text-xs font-medium text-slate-300"
          >
            {adminLanguage === "sv" ? "Meta-beskrivning" : "Meta Description"}
          </Label>
          <div className="flex items-center gap-2.5 flex-wrap justify-end">
            {fieldLayouts.metaDescription === "stacked" && (
              <CharacterCounter current={primaryMetaDesc.length} limit={160} />
            )}
            {translator && secondaryActiveLocales.length > 0 && (
              <AiTranslateMissingButton
                aiEnabled={aiEnabled}
                sourceEmpty={!primaryMetaDesc.trim()}
                hasMissingTargets={secondaryActiveLocales.some(
                  (loc) => !(translations[loc]?.metaDescription || "").trim()
                )}
                sourceLang={defaultLanguage}
                adminLanguage={adminLanguage}
                isLoading={translator.batchLoadingGroup === "meta-description"}
                onClick={() =>
                  translator.translateMissing({
                    groupKey: "meta-description",
                    sourceText: primaryMetaDesc,
                    sourceLang: defaultLanguage,
                    targetLocales: secondaryActiveLocales,
                    fieldContext: "meta-description",
                    isEmpty: (loc) =>
                      !(translations[loc]?.metaDescription || "").trim(),
                    onApply: (loc, val) =>
                      updateTranslation(loc, "metaDescription", val),
                  })
                }
              />
            )}
            <FieldLayoutToggle
              field="metaDescription"
              value={fieldLayouts.metaDescription}
              onChange={(mode) => onLayoutChange("metaDescription", mode)}
              adminLanguage={adminLanguage}
            />
          </div>
        </div>

        <div className={getLanguageGridClass(fieldLayouts.metaDescription, activeCount)}>
          {/* Primary Meta Description */}
          {pageActiveLanguages.includes(defaultLanguage) && (
            <div className="space-y-1">
              {fieldLayouts.metaDescription === "columns" && (
                <div className="flex items-center justify-end pr-1">
                  <CharacterCounter current={primaryMetaDesc.length} limit={160} />
                </div>
              )}
              <div className="flex items-start rounded-xl border border-slate-800 bg-slate-950/90 overflow-hidden focus-within:border-sky-500 transition">
                <span className="flex items-center gap-2 px-3 py-2.5 text-xs font-medium text-slate-400 bg-slate-900/70 border-r border-slate-800 shrink-0 w-20 self-stretch">
                  <FlagIcon code={defaultLanguage} size="sm" />
                  <span className="cms-text-code">
                    {
                      (
                        LANGUAGE_META[defaultLanguage] ||
                        getLanguageMeta(defaultLanguage)
                      ).code
                    }
                  </span>
                </span>
                <Textarea
                  id={primaryMetaDescId}
                  rows={2}
                  value={primaryMetaDesc}
                  aria-label={`${adminLanguage === "sv" ? "Meta-beskrivning" : "Meta Description"} – ${(LANGUAGE_META[defaultLanguage] || getLanguageMeta(defaultLanguage)).label}`}
                  onChange={(e) => setPrimaryMetaDesc(e.target.value)}
                  placeholder={
                    adminLanguage === "sv"
                      ? "Kort sammanfattning för sökmotorer och delning..."
                      : "Short summary for search engines and social sharing..."
                  }
                  className="min-h-[56px] border-0 bg-transparent px-3.5 py-2 text-xs text-white placeholder:text-slate-500 focus-visible:ring-0 focus-visible:ring-offset-0 resize-y"
                />
              </div>
            </div>
          )}

          {/* Secondary Active Languages Meta Description */}
          {secondaryActiveLocales.map((loc) => {
            const meta = LANGUAGE_META[loc] || getLanguageMeta(loc);
            const val = translations[loc]?.metaDescription || "";
            const aiKey = `page:meta-desc:${loc}`;
            return (
              <div key={loc} className="space-y-1">
                <div className="flex items-center justify-end pr-1">
                  <CharacterCounter current={val.length} limit={160} />
                </div>
                <div className="flex items-start rounded-xl border border-slate-800/80 bg-slate-950/60 overflow-hidden focus-within:border-sky-500 transition">
                  <span className="flex items-center gap-2 px-3 py-2 text-xs font-medium text-slate-400 bg-slate-900/50 border-r border-slate-800/80 shrink-0 w-20 self-stretch">
                    <FlagIcon code={loc} size="sm" />
                    <span className="cms-text-code">{meta.code}</span>
                  </span>
                  <Textarea
                    rows={2}
                    value={val}
                    aria-label={`${adminLanguage === "sv" ? "Meta-beskrivning" : "Meta Description"} – ${meta.label}`}
                    onChange={(e) =>
                      updateTranslation(loc, "metaDescription", e.target.value)
                    }
                    placeholder={
                      adminLanguage === "sv"
                        ? `Sammanfattning på ${meta.label}...`
                        : `Summary in ${meta.label}...`
                    }
                    className="min-h-[52px] flex-1 min-w-0 border-0 bg-transparent px-3.5 py-2 text-xs text-white placeholder:text-slate-500 focus-visible:ring-0 focus-visible:ring-offset-0 resize-y"
                  />
                  {translator && (
                    <AiFieldTranslateButton
                      aiEnabled={aiEnabled}
                      sourceEmpty={!primaryMetaDesc.trim()}
                      sourceLang={defaultLanguage}
                      targetLang={loc}
                      adminLanguage={adminLanguage}
                      fieldLabel={meta.label}
                      multiline={true}
                      isLoading={translator.loadingKey === aiKey}
                      isActive={translator.popover?.key === aiKey}
                      onClick={() => {
                        if (translator.popover?.key === aiKey) {
                          translator.dismissPopover();
                          return;
                        }
                        translator.translateSingle({
                          key: aiKey,
                          text: primaryMetaDesc,
                          sourceLang: defaultLanguage,
                          targetLang: loc,
                          fieldContext: "meta-description",
                        });
                      }}
                    />
                  )}
                </div>
                {translator && (
                  <AiFieldSuggestionsPopover
                    popover={translator.popover}
                    errorState={translator.errorState}
                    fieldKey={aiKey}
                    adminLanguage={adminLanguage}
                    multiline={true}
                    charLimit={160}
                    hasExistingValue={val.trim().length > 0}
                    onApply={(nextVal) => {
                      updateTranslation(loc, "metaDescription", nextVal);
                      translator.dismissPopover();
                    }}
                    onDismiss={translator.dismissPopover}
                    onRetry={(payload) => translator.translateSingle(payload)}
                  />
                )}
              </div>
            );
          })}
        </div>
        {translator?.batchFeedback["meta-description"] && (
          <p
            className={cn(
              "text-[11px]",
              translator.batchFeedback["meta-description"].type === "error"
                ? "text-rose-400"
                : "text-emerald-400"
            )}
          >
            {translator.batchFeedback["meta-description"].message}
          </p>
        )}
      </div>
    </div>
  );
}
