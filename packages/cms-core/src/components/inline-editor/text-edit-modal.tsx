"use client";

import React, { useState, useEffect, useMemo, useRef } from "react";
import { useTranslations } from "next-intl";
import { useEditorStore } from "@cms/state/editor-store";
import {
  X,
  Check,
  Maximize2,
  Minimize2,
  Languages,
  Loader2,
  RefreshCw,
} from "lucide-react";
import {
  Alert,
  AlertDescription,
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
  IconButton,
} from "@cms/components/ui";
import { useConfirm } from "@cms/components/confirm";
import { cn } from "@cms/utils/cn";
import { useCMSPageOptional } from "@cms/components/fields/provider";
import { DEFAULT_SITE_LANGUAGE } from "@cms/constants/languages";
import { CmsSettingsData } from "@cms/types/settings";
import {
  AiTranslationProvider,
  TranslationCandidate,
  TranslationResponse,
} from "@cms/ai/types";
import { TextFieldVariant } from "@cms/components/rich-text";
import { useSecondaryLocale } from "./use-secondary-locale";
import { TextEditorPanel } from "./text-editor-panel";
import { TranslationCandidatesPanel } from "./translation-candidates-panel";

/**
 * Returns true when a source field value has no meaningful text content to translate.
 * For richtext fields, HTML tags, &nbsp; entities, and whitespace are stripped first.
 */
export function isTranslationSourceEmpty(value: string, variant: string): boolean {
  if (!value) return true;
  if (variant === "richtext") {
    const stripped = value
      .replace(/<[^>]*>/g, " ")
      .replace(/&nbsp;/gi, " ")
      .replace(/\s+/g, " ")
      .trim();
    return stripped.length === 0;
  }
  return value.trim().length === 0;
}

/**
 * Returns true when multiple translation candidates should be presented in the selector panel.
 */
export function shouldShowCandidatesPanel(candidates: TranslationCandidate[]): boolean {
  return candidates.length >= 2;
}

export type TranslationErrorKind =
  | "timeout"
  | "overloaded"
  | "rate_limit"
  | "generic";

/**
 * Classifies upstream AI translation errors so the UI can show concise, actionable copy.
 */
export function classifyTranslationError(
  rawError: string | undefined,
  timedOut: boolean | undefined
): TranslationErrorKind {
  const message = rawError || "";
  if (timedOut || /timeout|aborted/i.test(message)) {
    return "timeout";
  }
  if (/\b503\b|UNAVAILABLE|high demand|overloaded/i.test(message)) {
    return "overloaded";
  }
  if (/\b429\b|quota|rate limit/i.test(message)) {
    return "rate_limit";
  }
  return "generic";
}

/**
 * Ensures short editor panels have enough vertical room when overlaid with candidate suggestions.
 */
export function resolveTargetOverlayMinHeightClass(
  variant: TextFieldVariant
): string {
  if (variant === "singleline") {
    return "min-h-[280px]";
  }
  if (variant === "multiline") {
    return "min-h-[300px]";
  }
  return "min-h-[320px]";
}

interface PendingCandidatesState {
  sourceLocale: string;
  targetLocale: string;
  directionLabel: string;
  directionShort: string;
  provider: AiTranslationProvider;
  model?: string;
  candidates: TranslationCandidate[];
}

interface FailedTranslationTarget {
  sourceLocale: string;
  targetLocale: string;
}

export interface TextEditModalProps {
  activeLanguages?: string[];
  aiTranslationEnabled?: boolean;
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
  aiTranslationEnabled: propAiTranslationEnabled,
  onSave,
}: TextEditModalProps) {
  const t = useTranslations("inlineEditor.textModal");
  const tCommon = useTranslations("common");
  const { confirm } = useConfirm();
  const { isModalOpen, selectedField, closeModal, adminLanguage } = useEditorStore();
  const cmsContext = useCMSPageOptional();

  const [isSaving, setIsSaving] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  // AI translation availability & runtime state
  const [fetchedAiEnabled, setFetchedAiEnabled] = useState<boolean>(false);
  const hasFetchedAiStatusRef = useRef(false);
  const translationRequestIdRef = useRef(0);
  const [translatingDirection, setTranslatingDirection] = useState<string | null>(null);
  const [translationError, setTranslationError] = useState<string | null>(null);
  const [lastFailedTranslation, setLastFailedTranslation] =
    useState<FailedTranslationTarget | null>(null);
  const [pendingCandidates, setPendingCandidates] =
    useState<PendingCandidatesState | null>(null);

  const isAiTranslationAvailable =
    propAiTranslationEnabled !== undefined
      ? propAiTranslationEnabled
      : fetchedAiEnabled;

  // Fetch public-safe AI translation availability once when modal opens without explicit prop
  useEffect(() => {
    if (!isModalOpen) return;
    if (propAiTranslationEnabled !== undefined) return;
    if (hasFetchedAiStatusRef.current) return;

    hasFetchedAiStatusRef.current = true;
    let cancelled = false;

    async function fetchAiAvailability() {
      try {
        const res = await fetch("/api/cms/settings", { method: "GET" });
        if (!res.ok || cancelled) return;
        const data = (await res.json()) as Partial<CmsSettingsData>;
        if (!cancelled) {
          setFetchedAiEnabled(
            Boolean(data?.aiTranslation?.enabled && data?.aiTranslation?.configured)
          );
        }
      } catch {
        // Ignore silently — keep translate buttons disabled
      }
    }

    fetchAiAvailability();
    return () => {
      cancelled = true;
    };
  }, [isModalOpen, propAiTranslationEnabled]);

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

  const clearTranslationUiState = () => {
    translationRequestIdRef.current++;
    setTranslatingDirection(null);
    setTranslationError(null);
    setLastFailedTranslation(null);
    setPendingCandidates(null);
  };

  // Sync local state when primary/secondary defaults change (e.g. new field selected)
  useEffect(() => {
    setLeftLocale(primaryLocale);
    setRightLocale(secondaryLocale);
  }, [primaryLocale, secondaryLocale, selectedField?.fieldId, selectedField?.nbr]);

  // Clear translation errors and pending candidates when modal closes or selected field changes
  useEffect(() => {
    if (!isModalOpen) {
      clearTranslationUiState();
      return;
    }
    clearTranslationUiState();
  }, [isModalOpen, selectedField?.fieldId, selectedField?.nbr]);

  // Swap handler for left column:
  const handleLeftLocaleChange = (newLocale: string) => {
    const norm = newLocale.toLowerCase();
    if (norm === rightLocale) {
      setRightLocale(leftLocale);
    }
    setLeftLocale(norm);
    clearTranslationUiState();
  };

  // Swap handler for right column:
  const handleRightLocaleChange = (newLocale: string) => {
    const norm = newLocale.toLowerCase();
    if (norm === leftLocale) {
      setLeftLocale(rightLocale);
    }
    setRightLocale(norm);
    setSecondaryLocale(norm);
    clearTranslationUiState();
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

  const leftValue = valuesByLocale[leftLocale] || "";
  const rightValue = valuesByLocale[rightLocale] || "";
  const isLeftSourceEmpty = isTranslationSourceEmpty(leftValue, fieldVariant);
  const isRightSourceEmpty = isTranslationSourceEmpty(rightValue, fieldVariant);
  const isTranslating = translatingDirection !== null;
  const translationFormat: "plain" | "richtext" =
    fieldVariant === "richtext" ? "richtext" : "plain";

  const leftToRightDirection = `${leftLocale}->${rightLocale}`;
  const rightToLeftDirection = `${rightLocale}->${leftLocale}`;
  const leftToRightLabel = `${isSvAdmin ? "Översätt" : "Translate"} ${leftLangCode} → ${rightLangCode}`;
  const rightToLeftLabel = `${isSvAdmin ? "Översätt" : "Translate"} ${rightLangCode} → ${leftLangCode}`;

  const isLeftToRightDisabled =
    !isAiTranslationAvailable || isLeftSourceEmpty || isTranslating || isSaving;
  const isRightToLeftDisabled =
    !isAiTranslationAvailable || isRightSourceEmpty || isTranslating || isSaving;

  const isLeftToRightActive =
    translatingDirection === leftToRightDirection ||
    (pendingCandidates?.sourceLocale === leftLocale &&
      pendingCandidates?.targetLocale === rightLocale);
  const isRightToLeftActive =
    translatingDirection === rightToLeftDirection ||
    (pendingCandidates?.sourceLocale === rightLocale &&
      pendingCandidates?.targetLocale === leftLocale);

  const getTranslateButtonTitle = (
    label: string,
    sourceLangCode: string,
    isSourceEmpty: boolean
  ): string => {
    if (!isAiTranslationAvailable) {
      return t("translateTooltipDisabled");
    }
    if (isSourceEmpty) {
      return t("sourceEmptyTooltip", { language: sourceLangCode });
    }
    return label;
  };

  const applyTranslationToLocale = async (
    targetLocale: string,
    translatedText: string
  ): Promise<boolean> => {
    const normalizedTarget = targetLocale.toLowerCase();
    const existingValue = valuesByLocale[normalizedTarget] || "";
    const targetHasContent = !isTranslationSourceEmpty(existingValue, fieldVariant);

    if (targetHasContent) {
      const confirmed = await confirm({
        title: t("translateOverwriteTitle"),
        description: t("translateOverwriteDescription", {
          language: formatLangCode(normalizedTarget),
        }),
        confirmLabel: t("translateOverwriteConfirm"),
        variant: "warning",
      });
      if (!confirmed) {
        return false;
      }
    }

    handleValueChange(normalizedTarget, translatedText);
    return true;
  };

  const handleTranslate = async (sourceLocale: string, targetLocale: string) => {
    const sourceKey = sourceLocale.toLowerCase();
    const targetKey = targetLocale.toLowerCase();
    const sourceValue = valuesByLocale[sourceKey] || "";

    if (
      !isAiTranslationAvailable ||
      isTranslationSourceEmpty(sourceValue, fieldVariant)
    ) {
      return;
    }

    const directionKey = `${sourceKey}->${targetKey}`;
    const sourceCode = formatLangCode(sourceKey);
    const targetCode = formatLangCode(targetKey);
    const directionShort = `${sourceCode} → ${targetCode}`;
    const directionLabel = `${isSvAdmin ? "Översätt" : "Translate"} ${directionShort}`;
    const requestId = ++translationRequestIdRef.current;

    setTranslationError(null);
    setLastFailedTranslation(null);
    setPendingCandidates(null);
    setTranslatingDirection(directionKey);

    const applyClassifiedError = (
      rawError: string | undefined,
      timedOut: boolean | undefined
    ) => {
      setLastFailedTranslation({
        sourceLocale: sourceKey,
        targetLocale: targetKey,
      });
      const kind = classifyTranslationError(rawError, timedOut);
      if (kind === "overloaded") {
        setTranslationError(t("translateErrorOverloaded"));
      } else if (kind === "timeout") {
        setTranslationError(t("translateErrorTimeout"));
      } else if (kind === "rate_limit") {
        setTranslationError(t("translateErrorRateLimit"));
      } else {
        setTranslationError(rawError || t("translationFailed"));
      }
    };

    try {
      const res = await fetch("/api/cms/translate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          text: sourceValue,
          sourceLang: sourceKey,
          targetLang: targetKey,
          format: translationFormat,
        }),
      });

      const data = (await res.json().catch(() => null)) as TranslationResponse | null;
      if (requestId !== translationRequestIdRef.current) return;

      if (!res.ok || !data?.success) {
        applyClassifiedError(data?.error, Boolean(data?.timedOut) || res.status === 504);
        return;
      }

      const rawCandidates =
        Array.isArray(data.candidates) && data.candidates.length > 0
          ? data.candidates
          : data.translatedText
            ? [{ text: data.translatedText }]
            : [];

      if (rawCandidates.length === 0) {
        applyClassifiedError(undefined, false);
        return;
      }

      if (shouldShowCandidatesPanel(rawCandidates)) {
        setPendingCandidates({
          sourceLocale: sourceKey,
          targetLocale: targetKey,
          directionLabel,
          directionShort,
          provider: data.provider,
          model: data.model,
          candidates: rawCandidates,
        });
        return;
      }

      await applyTranslationToLocale(targetKey, rawCandidates[0].text);
    } catch {
      if (requestId !== translationRequestIdRef.current) return;
      applyClassifiedError(undefined, false);
    } finally {
      if (requestId === translationRequestIdRef.current) {
        setTranslatingDirection(null);
      }
    }
  };

  const handleApplyCandidate = async (candidate: TranslationCandidate) => {
    if (!pendingCandidates) return;
    const applied = await applyTranslationToLocale(
      pendingCandidates.targetLocale,
      candidate.text
    );
    if (applied) {
      setPendingCandidates(null);
    }
  };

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
              {fieldVariant === "richtext"
                ? t("variantRichtext")
                : fieldVariant === "multiline"
                  ? t("variantMultiline")
                  : t("variantSingleline")}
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

        {/* Translation Error Alert (when 2 panels are active) */}
        {showSecondaryEditor && translationError && (
          <div className="mt-3 shrink-0">
            <Alert
              variant="destructive"
              className="py-2.5 px-3"
              onClose={() => {
                setTranslationError(null);
                setLastFailedTranslation(null);
              }}
            >
              <AlertDescription className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <span className="font-semibold">{t("translateErrorTitle")}:</span>{" "}
                  {translationError}
                </div>
                {lastFailedTranslation && !isTranslating && !isSaving && (
                  <Button
                    type="button"
                    variant="adminSecondary"
                    size="xs"
                    onClick={() =>
                      handleTranslate(
                        lastFailedTranslation.sourceLocale,
                        lastFailedTranslation.targetLocale
                      )
                    }
                    className="h-6 px-2.5 text-[11px] shrink-0 self-end sm:self-center"
                  >
                    <RefreshCw className="w-3 h-3" />
                    <span>{t("retryTranslate")}</span>
                  </Button>
                )}
              </AlertDescription>
            </Alert>
          </div>
        )}

        {/* Middle Editor Zone */}
        <div
          className={cn(
            "mt-3 flex-1 min-h-0 flex flex-col md:flex-row gap-3 items-stretch",
            isMaximized ? "overflow-hidden" : "overflow-y-auto"
          )}
        >
          {/* Left Editor Column */}
          <div className="flex-1 min-h-0 flex flex-col gap-2">
            {showSecondaryEditor && (
              <button
                type="button"
                disabled={isLeftToRightDisabled}
                aria-label={leftToRightLabel}
                aria-pressed={isLeftToRightActive}
                title={getTranslateButtonTitle(
                  leftToRightLabel,
                  leftLangCode,
                  isLeftSourceEmpty
                )}
                onClick={() => handleTranslate(leftLocale, rightLocale)}
                className={cn(
                  "self-start inline-flex items-center justify-center sm:justify-start gap-2 rounded-lg border px-3 py-1.5 text-xs font-medium transition select-none shadow-xs shrink-0",
                  isLeftToRightActive
                    ? "border-emerald-500/60 bg-emerald-500/15 text-emerald-200 hover:bg-emerald-500/20 hover:border-emerald-400/70 cursor-pointer"
                    : isLeftToRightDisabled
                      ? "border-slate-800 bg-slate-950/60 text-slate-400 opacity-60 cursor-not-allowed"
                      : "border-slate-700/80 bg-slate-900/80 text-slate-200 hover:bg-slate-800 hover:text-white hover:border-sky-500/40 cursor-pointer"
                )}
              >
                {translatingDirection === leftToRightDirection ? (
                  <Loader2 className="w-3.5 h-3.5 text-emerald-400 animate-spin shrink-0" />
                ) : (
                  <Languages
                    className={cn(
                      "w-3.5 h-3.5 shrink-0",
                      isLeftToRightActive
                        ? "text-emerald-400"
                        : isLeftToRightDisabled
                          ? "text-slate-400"
                          : "text-sky-400"
                    )}
                  />
                )}
                <span>
                  {translatingDirection === leftToRightDirection
                    ? `${t("translatingLabel")} ${leftLangCode} → ${rightLangCode}`
                    : leftToRightLabel}
                </span>
              </button>
            )}

            <div
              className={cn(
                "relative flex-1 min-h-0 flex flex-col",
                pendingCandidates?.targetLocale === leftLocale &&
                  !isMaximized &&
                  resolveTargetOverlayMinHeightClass(fieldVariant)
              )}
            >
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
              {pendingCandidates && pendingCandidates.targetLocale === leftLocale && (
                <TranslationCandidatesPanel
                  directionLabel={pendingCandidates.directionLabel}
                  directionShort={pendingCandidates.directionShort}
                  provider={pendingCandidates.provider}
                  model={pendingCandidates.model}
                  candidates={pendingCandidates.candidates}
                  format={translationFormat}
                  variant={fieldVariant}
                  pageLinkMap={pageLinkMap}
                  isSvAdmin={isSvAdmin}
                  onApply={handleApplyCandidate}
                  onDismiss={() => setPendingCandidates(null)}
                  disabled={isSaving}
                />
              )}
            </div>
          </div>

          {/* Right Editor Column */}
          {showSecondaryEditor && (
            <div className="flex-1 min-h-0 flex flex-col gap-2">
              <button
                type="button"
                disabled={isRightToLeftDisabled}
                aria-label={rightToLeftLabel}
                aria-pressed={isRightToLeftActive}
                title={getTranslateButtonTitle(
                  rightToLeftLabel,
                  rightLangCode,
                  isRightSourceEmpty
                )}
                onClick={() => handleTranslate(rightLocale, leftLocale)}
                className={cn(
                  "self-start md:self-end inline-flex items-center justify-center sm:justify-start gap-2 rounded-lg border px-3 py-1.5 text-xs font-medium transition select-none shadow-xs shrink-0",
                  isRightToLeftActive
                    ? "border-emerald-500/60 bg-emerald-500/15 text-emerald-200 hover:bg-emerald-500/20 hover:border-emerald-400/70 cursor-pointer"
                    : isRightToLeftDisabled
                      ? "border-slate-800 bg-slate-950/60 text-slate-400 opacity-60 cursor-not-allowed"
                      : "border-slate-700/80 bg-slate-900/80 text-slate-200 hover:bg-slate-800 hover:text-white hover:border-sky-500/40 cursor-pointer"
                )}
              >
                {translatingDirection === rightToLeftDirection ? (
                  <Loader2 className="w-3.5 h-3.5 text-emerald-400 animate-spin shrink-0" />
                ) : (
                  <Languages
                    className={cn(
                      "w-3.5 h-3.5 shrink-0",
                      isRightToLeftActive
                        ? "text-emerald-400"
                        : isRightToLeftDisabled
                          ? "text-slate-400"
                          : "text-sky-400"
                    )}
                  />
                )}
                <span>
                  {translatingDirection === rightToLeftDirection
                    ? `${t("translatingLabel")} ${rightLangCode} → ${leftLangCode}`
                    : rightToLeftLabel}
                </span>
              </button>

              <div
                className={cn(
                  "relative flex-1 min-h-0 flex flex-col",
                  pendingCandidates?.targetLocale === rightLocale &&
                    !isMaximized &&
                    resolveTargetOverlayMinHeightClass(fieldVariant)
                )}
              >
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
                {pendingCandidates && pendingCandidates.targetLocale === rightLocale && (
                  <TranslationCandidatesPanel
                    directionLabel={pendingCandidates.directionLabel}
                    directionShort={pendingCandidates.directionShort}
                    provider={pendingCandidates.provider}
                    model={pendingCandidates.model}
                    candidates={pendingCandidates.candidates}
                    format={translationFormat}
                    variant={fieldVariant}
                    pageLinkMap={pageLinkMap}
                    isSvAdmin={isSvAdmin}
                    onApply={handleApplyCandidate}
                    onDismiss={() => setPendingCandidates(null)}
                    disabled={isSaving}
                  />
                )}
              </div>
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
