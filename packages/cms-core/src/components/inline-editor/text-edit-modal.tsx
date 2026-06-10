"use client";

import React, { useState, useEffect, useMemo } from "react";
import { useTranslations } from "next-intl";
import { useEditorStore } from "@cms/state/editor-store";
import { X, Check } from "lucide-react";
import {
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
  IconButton,
} from "@cms/components/ui";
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

  const showSecondaryEditor = availableLanguages.length >= 2 && Boolean(secondaryLocale);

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

  return (
    <Dialog
      open={isModalOpen}
      onOpenChange={(open) => {
        if (!open) closeModal();
      }}
    >
      <DialogContent
        variant="admin"
        size={showSecondaryEditor ? "xl" : "lg"}
        className="border-slate-700/90 bg-slate-900 p-6 text-white shadow-2xl transition-all"
        hideCloseButton
      >
        <DialogDescription className="sr-only">
          {t("subtitle")}
        </DialogDescription>

        {/* Modal Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-800 pb-4">
          <div className="flex items-center gap-3">
            <DialogTitle className="text-lg font-semibold text-white">
              {t("title", { nbr: selectedField.nbr })}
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

        {/* Side-by-Side Two-Editor Grid */}
        <div
          className={`mt-5 grid gap-4 ${
            showSecondaryEditor
              ? "grid-cols-1 md:grid-cols-2"
              : "grid-cols-1"
          }`}
        >
          {/* Left / Primary Editor Panel */}
          <TextEditorPanel
            locale={primaryLocale}
            isPrimary={true}
            value={valuesByLocale[primaryLocale] || ""}
            onChange={(val) => handleValueChange(primaryLocale, val)}
            variant={fieldVariant}
            rows={fieldRows}
            toolbar={fieldToolbar}
            adminLanguage={adminLanguage}
            pageLinkMap={pageLinkMap}
          />

          {/* Right / Secondary Editor Panel (shown when at least 2 active languages) */}
          {showSecondaryEditor && (
            <TextEditorPanel
              locale={secondaryLocale}
              isPrimary={false}
              value={valuesByLocale[secondaryLocale] || ""}
              onChange={(val) => handleValueChange(secondaryLocale, val)}
              variant={fieldVariant}
              rows={fieldRows}
              toolbar={fieldToolbar}
              adminLanguage={adminLanguage}
              pageLinkMap={pageLinkMap}
              availableSecondaryLocales={eligibleLanguages}
              onSelectSecondaryLocale={setSecondaryLocale}
            />
          )}
        </div>

        {/* Footer */}
        <div className="mt-6 flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-t border-slate-800 pt-4">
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
