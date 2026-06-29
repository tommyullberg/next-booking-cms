"use client";

import React from "react";
import { useTranslations } from "next-intl";
import {
  FlagIcon,
  Input,
  Label,
  SegmentedControl,
} from "@cms/components/ui";
import { cn } from "@cms/utils/cn";
import {
  LANGUAGE_META,
  getLanguageMeta,
  SupportedLocale,
  AdminLanguage,
} from "@cms/constants/languages";
import { DefaultLanguageUrlPrefix } from "@cms/types/settings";
import {
  FieldLayoutMode,
  PageEditorFieldKey,
  PageEditorFieldLayouts,
} from "../types";
import { getLanguageGridClass } from "../utils";
import { FieldLayoutToggle } from "./field-layout-toggle";
import { cleanSlugInput, validateSlugInput } from "@cms/utils/slug";
import {
  AiFieldSuggestionsPopover,
  AiFieldTranslateButton,
  AiTranslateMissingButton,
  type StructuredFieldTranslator,
} from "../../../components/ai-field-translator";

export interface SlugEditorProps {
  pageId: number | string;
  isHomepage: boolean;
  defaultLanguage: SupportedLocale;
  defaultLanguageUrlPrefix: DefaultLanguageUrlPrefix;
  adminLanguage?: AdminLanguage;
  fieldLayouts: PageEditorFieldLayouts;
  onLayoutChange: (field: PageEditorFieldKey, mode: FieldLayoutMode) => void;
  pageActiveLanguages: string[];
  slugMode: "same" | "separate";
  onSlugModeChange: (mode: "same" | "separate") => void;
  slug: string;
  onSlugChange: (val: string) => void;
  onSlugBlur: () => void;
  separateSlugs: Record<string, string>;
  onSeparateSlugChange: (locale: string, val: string) => void;
  onSeparateSlugBlur: (locale: string) => void;
  slugErrors: Record<string, string>;
  slugValidation: { isValid: boolean; error: string | null };
  primaryTitle?: string;
  slugContextHint?: string;
  existingPages?: Array<{
    id: number | string;
    slug: string;
    page_title?: string;
  }>;
  aiEnabled?: boolean;
  translator?: StructuredFieldTranslator;
}

export function SlugEditor({
  pageId,
  isHomepage,
  defaultLanguage,
  defaultLanguageUrlPrefix,
  adminLanguage = "en",
  fieldLayouts,
  onLayoutChange,
  pageActiveLanguages,
  slugMode,
  onSlugModeChange,
  slug,
  onSlugChange,
  onSlugBlur,
  separateSlugs,
  onSeparateSlugChange,
  onSeparateSlugBlur,
  slugErrors,
  slugValidation,
  primaryTitle = "",
  slugContextHint,
  existingPages = [],
  aiEnabled = false,
  translator,
}: SlugEditorProps) {
  const t = useTranslations("pageEditor");
  const secondaryLocales = pageActiveLanguages.filter((l) => l !== defaultLanguage);
  const slugSourceText =
    (separateSlugs[defaultLanguage] || "").trim() || primaryTitle.trim();

  return (
    <div className='space-y-3 pt-2 border-t border-slate-800/80'>
      <div className='flex flex-col sm:flex-row sm:items-center justify-between gap-2'>
        <div>
          <Label className='block text-xs font-semibold text-slate-200'>
            {t("slugMode")}
          </Label>
          <p className='text-[11px] text-slate-400'>
            {isHomepage
              ? t("startpageSlugNotice")
              : t("slugHelp", { id: String(pageId) })}
          </p>
        </div>

        {!isHomepage && (
          <SegmentedControl<"same" | "separate">
            value={slugMode}
            onChange={onSlugModeChange}
            size='sm'
            options={[
              { value: "same", label: t("slugModeSame") },
              { value: "separate", label: t("slugModeSeparate") },
            ]}
          />
        )}
      </div>

      {isHomepage ? (
        <div className='flex items-center gap-2 rounded-xl border border-slate-800/80 bg-slate-950/40 px-3.5 py-2.5 text-xs text-slate-400 font-mono'>
          <span className='text-sky-400 font-semibold'>/</span>
          <span className='text-[11px] text-slate-500 font-sans'>
            ({t("startpageSlugHelp")})
          </span>
        </div>
      ) : slugMode === "same" ? (
        <div className='space-y-1.5'>
          <Label className='block text-xs font-medium text-slate-200'>
            {t("urlSlug")}
          </Label>
          <div
            className={cn(
              "flex items-center rounded-xl border bg-slate-950/90 overflow-hidden transition",
              slugErrors["common"] || !slugValidation.isValid
                ? "border-red-500 ring-1 ring-red-500/30"
                : "border-slate-800 focus-within:border-sky-500"
            )}
          >
            <span className='flex items-center justify-center px-2 py-2.5 text-xs font-mono text-slate-400 bg-slate-900/70 border-r border-slate-800 shrink-0 w-16'>
              {defaultLanguageUrlPrefix === "with-prefix"
                ? `/${defaultLanguage}/`
                : "/"}
            </span>
            <Input
              type='text'
              value={slug}
              onChange={(e) => onSlugChange(e.target.value)}
              onBlur={onSlugBlur}
              placeholder={String(pageId)}
              className='h-auto border-0 bg-transparent px-3.5 py-2.5 text-xs text-white font-mono placeholder:text-slate-500 focus-visible:ring-0 focus-visible:ring-offset-0'
            />
          </div>
          {(slugErrors["common"] ||
            (!slugValidation.isValid && slugValidation.error)) && (
            <p className='text-[11px] text-red-400 pl-1'>
              {slugErrors["common"] || slugValidation.error}
            </p>
          )}
          <p className='text-[11px] text-slate-400 pl-1'>
            {t("slugModeSameHelp")}
          </p>
        </div>
      ) : (
        <div className='space-y-2.5'>
          <div className='flex items-center justify-between gap-2'>
            <Label className='block text-xs font-medium text-slate-200'>
              {t("urlSlug")}
            </Label>
            <div className='flex items-center gap-2.5 flex-wrap justify-end'>
              {translator && secondaryLocales.length > 0 && (
                <AiTranslateMissingButton
                  aiEnabled={aiEnabled}
                  sourceEmpty={!slugSourceText}
                  hasMissingTargets={secondaryLocales.some(
                    (loc) => !(separateSlugs[loc] || "").trim()
                  )}
                  sourceLang={defaultLanguage}
                  adminLanguage={adminLanguage}
                  isLoading={translator.batchLoadingGroup === "url-slug"}
                  onClick={() =>
                    translator.translateMissing({
                      groupKey: "url-slug",
                      sourceText: slugSourceText,
                      sourceLang: defaultLanguage,
                      targetLocales: secondaryLocales,
                      fieldContext: "slug",
                      contextHint: slugContextHint,
                      isEmpty: (loc) => !(separateSlugs[loc] || "").trim(),
                      validateValue: (_loc, val) =>
                        validateSlugInput(val, {
                          currentPageId: pageId,
                          existingPages,
                        }),
                      onApply: (loc, val) =>
                        onSeparateSlugChange(loc, cleanSlugInput(val, false)),
                    })
                  }
                />
              )}
              {pageActiveLanguages.length >= 2 && (
                <FieldLayoutToggle
                  field='urlSlug'
                  value={fieldLayouts.urlSlug}
                  onChange={(mode) => onLayoutChange("urlSlug", mode)}
                  adminLanguage={adminLanguage}
                />
              )}
            </div>
          </div>

          <div
            className={getLanguageGridClass(
              fieldLayouts.urlSlug,
              pageActiveLanguages.length
            )}
          >
            {pageActiveLanguages.map((loc) => {
              const meta = LANGUAGE_META[loc] || getLanguageMeta(loc);
              const prefix =
                loc === defaultLanguage
                  ? defaultLanguageUrlPrefix === "with-prefix"
                    ? `/${defaultLanguage}/`
                    : "/"
                  : `/${loc}/`;
              const currentVal = separateSlugs[loc] || "";
              const err = slugErrors[loc];
              const isSecondary = loc !== defaultLanguage;
              const aiKey = `page:slug:${loc}`;

              return (
                <div key={loc} className='space-y-1'>
                  <div
                    className={cn(
                      "flex items-center rounded-xl border bg-slate-950/90 overflow-hidden transition",
                      err
                        ? "border-red-500 ring-1 ring-red-500/30"
                        : "border-slate-800 focus-within:border-sky-500"
                    )}
                  >
                    <span className='flex items-center gap-2 px-3 py-2 text-xs font-medium text-slate-400 bg-slate-900/70 border-r border-slate-800 shrink-0 w-20'>
                      <FlagIcon code={loc} size='sm' />
                      <span className='cms-text-code'>{meta.code}</span>
                    </span>
                    <span className='flex items-center justify-center px-2 py-2 text-xs font-mono text-slate-400 bg-slate-900/40 border-r border-slate-800/80 shrink-0 w-16'>
                      {prefix}
                    </span>
                    <Input
                      type='text'
                      value={currentVal}
                      onChange={(e) =>
                        onSeparateSlugChange(loc, e.target.value)
                      }
                      onBlur={() => onSeparateSlugBlur(loc)}
                      placeholder={String(pageId)}
                      className='h-auto flex-1 min-w-0 border-0 bg-transparent px-3.5 py-2 text-xs text-white font-mono placeholder:text-slate-500 focus-visible:ring-0 focus-visible:ring-offset-0'
                    />
                    {translator && isSecondary && (
                      <AiFieldTranslateButton
                        aiEnabled={aiEnabled}
                        sourceEmpty={!slugSourceText}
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
                            text: slugSourceText,
                            sourceLang: defaultLanguage,
                            targetLang: loc,
                            fieldContext: "slug",
                            contextHint: slugContextHint,
                          });
                        }}
                      />
                    )}
                  </div>
                  {err && (
                    <p className='text-[11px] text-red-400 pl-1'>{err}</p>
                  )}
                  {translator && isSecondary && (
                    <AiFieldSuggestionsPopover
                      popover={translator.popover}
                      errorState={translator.errorState}
                      fieldKey={aiKey}
                      adminLanguage={adminLanguage}
                      multiline={false}
                      isSlug={true}
                      hasExistingValue={currentVal.trim().length > 0}
                      validateValue={(val) =>
                        validateSlugInput(val, {
                          currentPageId: pageId,
                          existingPages,
                        })
                      }
                      onApply={(val) => {
                        onSeparateSlugChange(loc, cleanSlugInput(val, false));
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
          {translator?.batchFeedback["url-slug"] && (
            <p
              className={cn(
                "text-[11px]",
                translator.batchFeedback["url-slug"].type === "error"
                  ? "text-rose-400"
                  : "text-emerald-400"
              )}
            >
              {translator.batchFeedback["url-slug"].message}
            </p>
          )}
        </div>
      )}
    </div>
  );
}
