"use client";

import React, { useState, useEffect, useMemo } from "react";
import { useTranslations } from "next-intl";
import { useEditorStore } from "@cms/state/editor-store";
import {
  X,
  Check,
  Maximize2,
  Minimize2,
  Languages,
} from "lucide-react";
import {
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
  IconButton,
} from "@cms/components/ui";
import { cn } from "@cms/utils/cn";
import { useCMSPageOptional } from "@cms/components/fields/provider";
import { DEFAULT_SITE_LANGUAGE } from "@cms/constants/languages";
import { useSecondaryLocale } from "./use-secondary-locale";
import { TextEditorPanel } from "./text-editor-panel";

export interface TextEditModalProps {
  activeLanguages?: string[];
  onSave?: (data: {
    pageId: number | string;
    nbr: number;
    valuesByLocale?: Record<string, string>;
    content: string;
    locale: string;
    translations?: Record<string, string>;
  }) => Promise<void> | void;
}

export function TextEditModal({
  activeLanguages: propLanguages,
  onSave,
}: TextEditModalProps) {
  const t = useTranslations("inlineEditor.textModal");
  const tCommon = useTranslations("common");
  const { isModalOpen, selectedField, closeModal, adminLanguage } = useEditorStore();
  const cmsContext = useCMSPageOptional();

  const [isSaving, setIsSaving] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  // 1. Available active languages for the page
  const availableLanguages: string[] = useMemo(() => {
    if (propLanguages && propLanguages.length > 0) {
      return Array.from(new Set(propLanguages.map((l: string) => l.toLowerCase())));
    }
    const pageLangs = cmsContext?.page?.active_languages;
    if (
      pageLangs &&
      Array.isArray(pageLangs) &&
      pageLangs.length > 0
    ) {
      return Array.from(
        new Set(pageLangs.map((l: string) => l.toLowerCase()))
      );
    }
    return ["sv", "en"];
  }, [propLanguages, cmsContext?.page?.active_languages]);

  // 2. Requirement B2: Determine Primary (Left) Editor Locale
  // Always display the active language of the current page if that language is active for the page.
  // Otherwise use the first active page language according to configured priority.
  const primaryLocale: string = useMemo(() => {
    const pageLocale = (
      selectedField?.locale ||
      cmsContext?.locale ||
      ""
    ).toLowerCase();

    if (pageLocale && availableLanguages.includes(pageLocale)) {
      return pageLocale;
    }
    return availableLanguages[0] || "sv";
  }, [selectedField?.locale, cmsContext?.locale, availableLanguages]);

  // 3. Requirement B2 & B3: Determine Secondary (Right) Editor Locale with SSR-safe persistence
  const {
    secondaryLocale,
    setSecondaryLocale,
    eligibleLanguages,
  } = useSecondaryLocale({
    availableLanguages,
    primaryLocale,
  });

  // Local selection state for left and right editors
  const [leftLocale, setLeftLocale] = useState<string>(primaryLocale);
  const [rightLocale, setRightLocale] = useState<string>(secondaryLocale);
  const [isMaximized, setIsMaximized] = useState(false);

  // Sync local state when primary/secondary defaults change (e.g. new field selected)
  useEffect(() => {
    setLeftLocale(primaryLocale);
    setRightLocale(secondaryLocale);
  }, [primaryLocale, secondaryLocale, selectedField?.fieldId, selectedField?.nbr]);

  // Swap handler for left column:
  const handleLeftLocaleChange = (newLocale: string) => {
    const norm = newLocale.toLowerCase();
    if (norm === rightLocale) {
      setRightLocale(leftLocale);
    }
    setLeftLocale(norm);
  };

  // Swap handler for right column:
  const handleRightLocaleChange = (newLocale: string) => {
    const norm = newLocale.toLowerCase();
    if (norm === leftLocale) {
      setLeftLocale(rightLocale);
    }
    setRightLocale(norm);
    setSecondaryLocale(norm);
  };

  const showSecondaryEditor =
    availableLanguages.length >= 2 && Boolean(rightLocale) && leftLocale !== rightLocale;

  // 4. Per-locale content storage
  const [valuesByLocale, setValuesByLocale] = useState<Record<string, string>>({});

  useEffect(() => {
    if (selectedField?.fieldType === "TEXT") {
      const initial: Record<string, string> = {};

      // Seed translations map if present
      if (selectedField.translations) {
        for (const [loc, text] of Object.entries(selectedField.translations)) {
          if (loc) {
            initial[loc.toLowerCase()] = text || "";
          }
        }
      }

      // Seed primary content
      const fieldLocale = (selectedField.locale || primaryLocale).toLowerCase();
      if (selectedField.content !== undefined && selectedField.content !== null) {
        initial[fieldLocale] = selectedField.content;
      }

      setValuesByLocale(initial);
      setStatusMessage(null);
    }
  }, [selectedField, primaryLocale]);

  if (!isModalOpen || selectedField?.fieldType !== "TEXT") {
    return null;
  }

  const handleValueChange = (locale: string, newValue: string) => {
    setValuesByLocale((prev) => ({
      ...prev,
      [locale.toLowerCase()]: newValue,
    }));
  };

  const handleSave = async () => {
    setIsSaving(true);
    setStatusMessage(null);
    try {
      const primaryContent = valuesByLocale[primaryLocale] || "";

      // Construct payload with independent per-locale values
      const payload = {
        pageId: selectedField.pageId,
        nbr: selectedField.nbr,
        valuesByLocale,
        content: primaryContent,
        locale: primaryLocale,
        translations: valuesByLocale,
        classNames: selectedField.classNames,
        textType: selectedField.textType,
        rows: selectedField.rows,
        defaultLanguage: cmsContext?.urlConfig?.defaultLanguage || DEFAULT_SITE_LANGUAGE,
      };

      if (onSave) {
        await onSave(payload);
      } else {
        const res = await fetch("/api/cms/fields/text", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        });

        if (!res.ok) {
          throw new Error("Failed to save text field");
        }
      }

      closeModal();
      if (typeof window !== "undefined") {
        window.location.reload();
      }
    } catch {
      setStatusMessage(t("saveFailed"));
    } finally {
      setIsSaving(false);
    }
  };

  const fieldVariant = selectedField.variant || "singleline";
  const fieldRows = selectedField.rows || 3;
  const fieldToolbar = selectedField.toolbar || "standard";
  const pageLinkMap = cmsContext?.pageLinkMap;

  const isSvAdmin = adminLanguage === "sv";
  const fieldLabel = selectedField.label?.trim();
  const modalTitle = fieldLabel
    ? isSvAdmin
      ? `Redigera textfält #${selectedField.nbr} - ${fieldLabel}`
      : `Edit Textfield #${selectedField.nbr} - ${fieldLabel}`
    : isSvAdmin
      ? `Redigera textfält #${selectedField.nbr}`
      : `Edit Textfield #${selectedField.nbr}`;

  const formatLangCode = (loc: string) =>
    loc ? loc.charAt(0).toUpperCase() + loc.slice(1).toLowerCase() : "";
  const leftLangCode = formatLangCode(leftLocale);
  const rightLangCode = formatLangCode(rightLocale);

  const dialogSizeClass = isMaximized
    ? "w-[96vw] max-w-[96vw] h-[92vh] max-h-[92vh]"
    : showSecondaryEditor
      ? fieldVariant === "richtext"
        ? "max-w-5xl w-full"
        : "max-w-4xl w-full"
      : "max-w-2xl w-full";

  return (
    <Dialog
      open={isModalOpen}
      onOpenChange={(open) => {
        if (!open) closeModal();
      }}
    >
      <DialogContent
        variant="admin"
        size={isMaximized ? "full" : showSecondaryEditor ? "full" : "xl"}
        className={cn(
          "border-slate-700/90 bg-slate-900 p-6 text-white shadow-2xl transition-all flex flex-col",
          dialogSizeClass
        )}
        hideCloseButton
      >
        <DialogDescription className="sr-only">
          {t("subtitle")}
        </DialogDescription>

        {/* Modal Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-800 pb-4 shrink-0">
          <div className="flex items-center gap-3">
            <DialogTitle className="text-lg font-semibold text-white">
              {modalTitle}
            </DialogTitle>
            <span className="rounded-md border border-sky-500/30 bg-sky-500/15 px-2.5 py-0.5 text-[11px] font-medium text-sky-300">
              {availableLanguages.length === 1
                ? t("activeLanguage", { count: 1 })
                : t("activeLanguages", { count: availableLanguages.length })}
            </span>
            <span className="rounded bg-slate-800 px-2 py-0.5 text-[10px] font-mono font-medium text-slate-400 uppercase">
              {fieldVariant}
            </span>
          </div>

          <div className="flex items-center gap-1">
            <IconButton
              type="button"
              variant="ghost"
              size="xs"
              aria-label={
                isMaximized
                  ? isSvAdmin
                    ? "Återställ fönsterstorlek"
                    : "Restore window size"
                  : isSvAdmin
                    ? "Maximera fönster"
                    : "Maximize window"
              }
              onClick={() => setIsMaximized((prev) => !prev)}
              className="text-slate-400 hover:bg-slate-800 hover:text-white"
            >
              {isMaximized ? (
                <Minimize2 className="w-4 h-4" />
              ) : (
                <Maximize2 className="w-4 h-4" />
              )}
            </IconButton>

            <IconButton
              type="button"
              variant="ghost"
              size="xs"
              aria-label={tCommon("cancel")}
              onClick={closeModal}
              className="text-slate-400 hover:bg-slate-800 hover:text-white"
            >
              <X className="w-4 h-4" />
            </IconButton>
          </div>
        </div>

        {/* Translation Control Bar (above editor panels when 2 panels are active) */}
        {showSecondaryEditor && (
          <div className="mt-3 flex flex-col sm:flex-row items-stretch sm:items-center gap-2 shrink-0">
            <button
              type="button"
              disabled
              aria-label={`${isSvAdmin ? "Översätt" : "Translate"} ${leftLangCode} → ${rightLangCode}`}
              title={
                isSvAdmin
                  ? `Översätt ${leftLangCode} → ${rightLangCode} (Kommer senare)`
                  : `Translate ${leftLangCode} → ${rightLangCode} (Coming soon)`
              }
              className="inline-flex items-center justify-center sm:justify-start gap-2 rounded-lg border border-slate-800 bg-slate-950/60 px-3 py-1.5 text-xs font-medium text-slate-400 opacity-60 cursor-not-allowed transition select-none shadow-xs"
            >
              <Languages className="w-3.5 h-3.5 text-slate-400 shrink-0" />
              <span>
                {isSvAdmin ? "Översätt" : "Translate"} {leftLangCode} → {rightLangCode}
              </span>
              <span className="rounded bg-slate-800/80 px-1.5 py-0.5 text-[9px] font-mono uppercase tracking-wider text-slate-400">
                {isSvAdmin ? "Kommer senare" : "Coming soon"}
              </span>
            </button>

            <button
              type="button"
              disabled
              aria-label={`${isSvAdmin ? "Översätt" : "Translate"} ${rightLangCode} → ${leftLangCode}`}
              title={
                isSvAdmin
                  ? `Översätt ${rightLangCode} → ${leftLangCode} (Kommer senare)`
                  : `Translate ${rightLangCode} → ${leftLangCode} (Coming soon)`
              }
              className="inline-flex items-center justify-center sm:justify-start gap-2 rounded-lg border border-slate-800 bg-slate-950/60 px-3 py-1.5 text-xs font-medium text-slate-400 opacity-60 cursor-not-allowed transition select-none shadow-xs"
            >
              <Languages className="w-3.5 h-3.5 text-slate-400 shrink-0" />
              <span>
                {isSvAdmin ? "Översätt" : "Translate"} {rightLangCode} → {leftLangCode}
              </span>
              <span className="rounded bg-slate-800/80 px-1.5 py-0.5 text-[9px] font-mono uppercase tracking-wider text-slate-400">
                {isSvAdmin ? "Kommer senare" : "Coming soon"}
              </span>
            </button>
          </div>
        )}

        {/* Middle Editor Zone */}
        <div
          className={cn(
            "mt-3 flex-1 min-h-0 flex flex-col md:flex-row gap-3 items-stretch",
            isMaximized ? "overflow-hidden" : "overflow-y-auto"
          )}
        >
          {/* Left Editor Panel */}
          <div className="flex-1 min-h-0 flex flex-col">
            <TextEditorPanel
              locale={leftLocale}
              isPrimary={true}
              value={valuesByLocale[leftLocale] || ""}
              onChange={(val) => handleValueChange(leftLocale, val)}
              variant={fieldVariant}
              rows={fieldRows}
              toolbar={fieldToolbar}
              adminLanguage={adminLanguage}
              pageLinkMap={pageLinkMap}
              availableLocales={availableLanguages}
              onSelectLocale={handleLeftLocaleChange}
            />
          </div>

          {/* Right Editor Panel */}
          {showSecondaryEditor && (
            <div className="flex-1 min-h-0 flex flex-col">
              <TextEditorPanel
                locale={rightLocale}
                isPrimary={false}
                value={valuesByLocale[rightLocale] || ""}
                onChange={(val) => handleValueChange(rightLocale, val)}
                variant={fieldVariant}
                rows={fieldRows}
                toolbar={fieldToolbar}
                adminLanguage={adminLanguage}
                pageLinkMap={pageLinkMap}
                availableLocales={availableLanguages}
                onSelectLocale={handleRightLocaleChange}
              />
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="mt-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-t border-slate-800 pt-3 shrink-0">
          <div className="text-xs text-slate-400">
            {statusMessage || t("subtitle")}
          </div>

          <div className="flex items-center justify-end gap-2">
            <Button
              type="button"
              variant="adminSecondary"
              size="sm"
              onClick={closeModal}
            >
              {tCommon("cancel")}
            </Button>
            <Button
              type="button"
              variant="adminPrimary"
              size="sm"
              onClick={handleSave}
              loading={isSaving}
              loadingText={tCommon("loading")}
            >
              <Check className="w-3.5 h-3.5" />
              <span>{tCommon("save")}</span>
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
