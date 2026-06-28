"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  AlertTriangle,
  Check,
  ChevronLeft,
  ChevronRight,
  Languages,
  Loader2,
  RotateCcw,
  Sparkles,
  X,
} from "lucide-react";
import { Badge, Button } from "@cms/components/ui";
import {
  resolveCandidateLabel,
  type OverlayViewMode,
} from "@cms/components/inline-editor/translation-candidates-panel";
import {
  AiTranslationProvider,
  TranslationCandidate,
  TranslationFieldContext,
} from "@cms/ai/types";
import {
  AdminLanguage,
  LANGUAGE_META,
  getAdminLanguageLabel,
  getLanguageMeta,
} from "@cms/constants/languages";
import { CmsSettingsData } from "@cms/types/settings";
import { cleanSlugInput } from "@cms/utils/slug";
import { cn } from "@cms/utils/cn";

export const ADMIN_AI_SINGLELINE_VIEW_MODE_STORAGE_KEY =
  "cms_ai_admin_fields_view_mode_singleline";
export const ADMIN_AI_MULTILINE_VIEW_MODE_STORAGE_KEY =
  "cms_ai_admin_fields_view_mode_multiline";

function resolveAdminAiViewModeKey(multiline: boolean): string {
  return multiline
    ? ADMIN_AI_MULTILINE_VIEW_MODE_STORAGE_KEY
    : ADMIN_AI_SINGLELINE_VIEW_MODE_STORAGE_KEY;
}

function getDefaultAdminAiViewMode(multiline: boolean): OverlayViewMode {
  return multiline ? "arrows" : "list";
}

/**
 * Reads the persisted view mode for structured admin field AI translation popovers.
 * Singleline fields default to "list"; multiline fields default to "arrows".
 */
export function readStoredAdminAiViewMode(
  multiline: boolean
): OverlayViewMode {
  const defaultMode = getDefaultAdminAiViewMode(multiline);
  if (typeof window === "undefined") {
    return defaultMode;
  }
  try {
    const stored = window.localStorage.getItem(
      resolveAdminAiViewModeKey(multiline)
    );
    if (stored === "list" || stored === "arrows") {
      return stored;
    }
  } catch {
    // Ignore storage access errors (e.g. private browsing restrictions).
  }
  return defaultMode;
}

/**
 * Persists the preferred view mode for structured admin field AI translation popovers.
 */
export function writeStoredAdminAiViewMode(
  mode: OverlayViewMode,
  multiline: boolean
): void {
  if (typeof window === "undefined") {
    return;
  }
  try {
    window.localStorage.setItem(resolveAdminAiViewModeKey(multiline), mode);
  } catch {
    // Ignore storage quota or access errors.
  }
}

const PROVIDER_LABELS: Record<AiTranslationProvider, string> = {
  gemini: "Gemini",
  openai: "OpenAI",
  anthropic: "Claude",
  deepl: "DeepL",
};

function getLocaleShortCode(locale: string): string {
  const norm = locale.toLowerCase();
  const meta = LANGUAGE_META[norm] || getLanguageMeta(norm);
  return meta.code || locale.toUpperCase();
}

function formatDirectionLabel(sourceLang: string, targetLang: string): string {
  const src = getLocaleShortCode(sourceLang);
  const tgt = getLocaleShortCode(targetLang);
  return `${src} → ${tgt}`;
}

function localizeApiError(
  status: number,
  rawError: string | undefined,
  timedOut: boolean | undefined,
  isSv: boolean
): string {
  if (timedOut || status === 504) {
    return isSv
      ? "Översättningsanropet tog för lång tid (timeout). Försök igen eller höj timeouten i AI-inställningarna."
      : "The translation request timed out. Try again or increase the timeout in AI Settings.";
  }
  if (status === 429) {
    return isSv
      ? "Rate limit eller kvot nådd hos AI-leverantören (HTTP 429). Försök igen senare eller byt modell i AI-inställningarna."
      : "Rate limit or quota reached for the AI provider (HTTP 429). Try again later or switch models in AI Settings.";
  }
  if (status === 503 && rawError && /overloaded|high demand|unavailable/i.test(rawError)) {
    return isSv
      ? "AI-tjänsten är tillfälligt överbelastad (HTTP 503). Försök igen om en liten stund."
      : "The AI service is temporarily experiencing high demand (HTTP 503). Please try again shortly.";
  }
  if (rawError && rawError.trim()) {
    return rawError.trim();
  }
  return isSv
    ? "Kunde inte hämta översättningsförslag."
    : "Could not fetch translation suggestions.";
}

/**
 * Checks whether AI translation is enabled and configured in CMS Settings.
 * Uses the provided prop immediately when defined; otherwise fetches /api/cms/settings.
 */
export function useAiTranslationAvailability(
  explicitEnabled?: boolean
): boolean {
  const [fetchedEnabled, setFetchedEnabled] = useState(false);

  useEffect(() => {
    if (explicitEnabled !== undefined) {
      return;
    }
    let cancelled = false;
    async function checkAvailability() {
      try {
        const res = await fetch("/api/cms/settings", { method: "GET" });
        if (!res.ok || cancelled) {
          return;
        }
        const data = (await res.json()) as Partial<CmsSettingsData>;
        if (!cancelled) {
          setFetchedEnabled(
            Boolean(
              data?.aiTranslation?.enabled && data?.aiTranslation?.configured
            )
          );
        }
      } catch {
        // Keep AI buttons disabled silently when status cannot be loaded.
      }
    }
    checkAvailability();
    return () => {
      cancelled = true;
    };
  }, [explicitEnabled]);

  return explicitEnabled !== undefined ? explicitEnabled : fetchedEnabled;
}

export interface ActiveStructuredPopoverState {
  key: string;
  sourceLang: string;
  targetLang: string;
  fieldContext: TranslationFieldContext;
  provider: AiTranslationProvider;
  model?: string;
  candidates: TranslationCandidate[];
}

export interface StructuredErrorState {
  key: string;
  message: string;
  retryPayload: TranslateSingleParams;
}

const MAX_CONTEXT_HINT_LENGTH = 500;

/**
 * Formats active page titles into a compact reference hint for slug translation
 * so the AI can preserve proper nouns/property names and match target titles.
 */
export function buildPageTitlesContextHint(options: {
  defaultLanguage: string;
  primaryTitle: string;
  translations: Record<string, { pageTitle?: string } | undefined>;
  activeLocales: string[];
  useSamePageTitle?: boolean;
}): string | undefined {
  const trimmedPrimary = options.primaryTitle.trim();
  if (options.useSamePageTitle) {
    return trimmedPrimary
      ? `Page title (same across all languages): "${trimmedPrimary}"`.slice(
          0,
          MAX_CONTEXT_HINT_LENGTH
        )
      : undefined;
  }

  const defNorm = options.defaultLanguage.trim().toLowerCase();
  const entries: string[] = [];
  const seen = new Set<string>();

  if (trimmedPrimary) {
    entries.push(`${defNorm}="${trimmedPrimary}"`);
    seen.add(defNorm);
  }

  for (const loc of options.activeLocales) {
    const norm = loc.trim().toLowerCase();
    if (!norm || seen.has(norm)) continue;
    const val = (options.translations[norm]?.pageTitle || "").trim();
    if (val) {
      entries.push(`${norm}="${val}"`);
      seen.add(norm);
    }
  }

  if (entries.length === 0) {
    return undefined;
  }

  return `Page titles: ${entries.join(", ")}`.slice(0, MAX_CONTEXT_HINT_LENGTH);
}

export interface TranslateSingleParams {
  key: string;
  text: string;
  sourceLang: string;
  targetLang: string;
  fieldContext: TranslationFieldContext;
  contextHint?: string;
}

export interface TranslateMissingParams {
  groupKey: string;
  sourceText: string;
  sourceLang: string;
  targetLocales: string[];
  fieldContext: TranslationFieldContext;
  contextHint?: string;
  isEmpty: (locale: string) => boolean;
  onApply: (locale: string, value: string) => void;
  validateValue?: (
    locale: string,
    value: string
  ) => { isValid: boolean; error: string | null };
}

export interface TranslateMissingBatchEntry {
  id: string;
  text: string;
  targetLang: string;
  fieldContext: TranslationFieldContext;
  contextHint?: string;
  label?: string;
  validateValue?: (value: string) => { isValid: boolean; error: string | null };
  onApply: (value: string) => void;
}

export interface TranslateMissingBatchParams {
  groupKey: string;
  sourceLang: string;
  entries: TranslateMissingBatchEntry[];
}

export interface BatchFeedbackItem {
  type: "success" | "error";
  message: string;
}

export interface StructuredFieldTranslator {
  loadingKey: string | null;
  batchLoadingGroup: string | null;
  popover: ActiveStructuredPopoverState | null;
  errorState: StructuredErrorState | null;
  batchFeedback: Record<string, BatchFeedbackItem>;
  translateSingle: (params: TranslateSingleParams) => Promise<void>;
  translateMissing: (params: TranslateMissingParams) => Promise<void>;
  translateMissingBatch: (params: TranslateMissingBatchParams) => Promise<void>;
  dismissPopover: () => void;
  clearError: () => void;
  clearFeedback: (groupKey: string) => void;
}

/**
 * Shared state manager for Alt 1 structured-field AI translation inside admin views.
 * Keeps only one suggestion popover open at a time and protects against stale responses.
 */
export function useStructuredFieldTranslator(
  adminLanguage: AdminLanguage = "en"
): StructuredFieldTranslator {
  const isSv = adminLanguage === "sv";
  const [loadingKey, setLoadingKey] = useState<string | null>(null);
  const [batchLoadingGroup, setBatchLoadingGroup] = useState<string | null>(
    null
  );
  const [popover, setPopover] =
    useState<ActiveStructuredPopoverState | null>(null);
  const [errorState, setErrorState] = useState<StructuredErrorState | null>(
    null
  );
  const [batchFeedback, setBatchFeedback] = useState<
    Record<string, BatchFeedbackItem>
  >({});

  const requestIdRef = useRef(0);

  const dismissPopover = useCallback(() => {
    requestIdRef.current += 1;
    setPopover(null);
    setErrorState(null);
    setLoadingKey(null);
  }, []);

  const clearError = useCallback(() => {
    setErrorState(null);
  }, []);

  const clearFeedback = useCallback((groupKey: string) => {
    setBatchFeedback((prev) => {
      if (!(groupKey in prev)) return prev;
      const next = { ...prev };
      delete next[groupKey];
      return next;
    });
  }, []);

  const translateSingle = useCallback(
    async (params: TranslateSingleParams) => {
      const trimmed = params.text.trim();
      if (!trimmed) {
        return;
      }

      const currentReqId = ++requestIdRef.current;
      setLoadingKey(params.key);
      setErrorState(null);
      setPopover(null);

      try {
        const res = await fetch("/api/cms/translate", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            text: trimmed,
            sourceLang: params.sourceLang,
            targetLang: params.targetLang,
            format: "plain",
            fieldContext: params.fieldContext,
            ...(params.contextHint ? { contextHint: params.contextHint } : {}),
          }),
        });

        const data = (await res.json().catch(() => ({}))) as {
          success?: boolean;
          translatedText?: string;
          candidates?: TranslationCandidate[];
          provider?: AiTranslationProvider;
          model?: string;
          error?: string;
          timedOut?: boolean;
        };

        if (currentReqId !== requestIdRef.current) {
          return;
        }

        if (!res.ok || data.success === false) {
          setErrorState({
            key: params.key,
            message: localizeApiError(
              res.status,
              data.error,
              data.timedOut,
              isSv
            ),
            retryPayload: params,
          });
          return;
        }

        const rawCandidates =
          Array.isArray(data.candidates) && data.candidates.length > 0
            ? data.candidates
            : data.translatedText
              ? [{ text: data.translatedText }]
              : [];

        const candidates = rawCandidates
          .map((cand) => ({
            ...cand,
            text:
              params.fieldContext === "slug"
                ? cleanSlugInput(cand.text, false)
                : cand.text.trim(),
          }))
          .filter((cand) => cand.text.length > 0);

        if (candidates.length === 0) {
          setErrorState({
            key: params.key,
            message: isSv
              ? "AI-tjänsten returnerade inga giltiga förslag."
              : "The AI service returned no usable suggestions.",
            retryPayload: params,
          });
          return;
        }

        setPopover({
          key: params.key,
          sourceLang: params.sourceLang,
          targetLang: params.targetLang,
          fieldContext: params.fieldContext,
          provider: data.provider || "gemini",
          model: data.model,
          candidates,
        });
      } catch {
        if (currentReqId !== requestIdRef.current) {
          return;
        }
        setErrorState({
          key: params.key,
          message: isSv
            ? "Nätverksfel vid kontakt med översättningstjänsten."
            : "Network error while contacting the translation service.",
          retryPayload: params,
        });
      } finally {
        if (currentReqId === requestIdRef.current) {
          setLoadingKey(null);
        }
      }
    },
    [isSv]
  );

  const translateMissingBatch = useCallback(
    async (params: TranslateMissingBatchParams) => {
      const validEntries = params.entries.filter(
        (entry) => entry.text.trim().length > 0
      );
      if (validEntries.length === 0) {
        return;
      }

      const currentReqId = ++requestIdRef.current;
      setBatchLoadingGroup(params.groupKey);
      clearFeedback(params.groupKey);
      setErrorState(null);

      try {
        const res = await fetch("/api/cms/translate/batch", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            sourceLang: params.sourceLang,
            items: validEntries.map((entry) => ({
              id: entry.id,
              text: entry.text.trim(),
              targetLang: entry.targetLang,
              fieldContext: entry.fieldContext,
              ...(entry.contextHint ? { contextHint: entry.contextHint } : {}),
            })),
          }),
        });

        const data = (await res.json().catch(() => ({}))) as {
          success?: boolean;
          translations?: Record<string, string>;
          error?: string;
          timedOut?: boolean;
        };

        if (currentReqId !== requestIdRef.current) {
          return;
        }

        if (!res.ok || data.success === false) {
          const message = localizeApiError(
            res.status,
            data.error,
            data.timedOut,
            isSv
          );
          setBatchFeedback((prev) => ({
            ...prev,
            [params.groupKey]: { type: "error", message },
          }));
          return;
        }

        const map = data.translations || {};
        let filledCount = 0;
        const blocked: string[] = [];

        for (const entry of validEntries) {
          const rawVal = map[entry.id];
          if (typeof rawVal !== "string" || !rawVal.trim()) {
            continue;
          }
          const finalVal =
            entry.fieldContext === "slug"
              ? cleanSlugInput(rawVal, false)
              : rawVal.trim();
          if (!finalVal) {
            continue;
          }
          if (entry.validateValue && !entry.validateValue(finalVal).isValid) {
            blocked.push(
              entry.label
                ? `${entry.label} (${finalVal})`
                : `${getLocaleShortCode(entry.targetLang)} (${finalVal})`
            );
            continue;
          }
          entry.onApply(finalVal);
          filledCount += 1;
        }

        if (blocked.length > 0) {
          setBatchFeedback((prev) => ({
            ...prev,
            [params.groupKey]: {
              type: "error",
              message: isSv
                ? `Översatte ${filledCount} fält i 1 anrop. Kunde inte använda slug för ${blocked.join(", ")} (reserverad eller upptagen).`
                : `Translated ${filledCount} fields in 1 request. Could not apply slug for ${blocked.join(", ")} (reserved or already in use).`,
            },
          }));
        } else if (filledCount > 0) {
          setBatchFeedback((prev) => ({
            ...prev,
            [params.groupKey]: {
              type: "success",
              message: isSv
                ? `Översatte ${filledCount} saknade ${filledCount === 1 ? "fält" : "fält"} i 1 anrop.`
                : `Translated ${filledCount} missing ${filledCount === 1 ? "field" : "fields"} in 1 request.`,
            },
          }));
        } else {
          setBatchFeedback((prev) => ({
            ...prev,
            [params.groupKey]: {
              type: "error",
              message: isSv
                ? "AI-tjänsten returnerade inga användbara översättningar."
                : "The AI service returned no usable translations.",
            },
          }));
        }
      } catch {
        if (currentReqId !== requestIdRef.current) {
          return;
        }
        setBatchFeedback((prev) => ({
          ...prev,
          [params.groupKey]: {
            type: "error",
            message: isSv
              ? "Nätverksfel vid översättning av saknade fält."
              : "Network error while translating missing fields.",
          },
        }));
      } finally {
        if (currentReqId === requestIdRef.current) {
          setBatchLoadingGroup(null);
        }
      }
    },
    [clearFeedback, isSv]
  );

  const translateMissing = useCallback(
    async (params: TranslateMissingParams) => {
      const trimmed = params.sourceText.trim();
      if (!trimmed) {
        return;
      }

      const emptyLocales = params.targetLocales.filter((loc) =>
        params.isEmpty(loc)
      );
      if (emptyLocales.length === 0) {
        return;
      }

      const entries: TranslateMissingBatchEntry[] = emptyLocales.map((loc) => ({
        id: `${params.groupKey}:${loc}`,
        text: trimmed,
        targetLang: loc,
        fieldContext: params.fieldContext,
        contextHint: params.contextHint,
        label: getLocaleShortCode(loc),
        validateValue: params.validateValue
          ? (val) => params.validateValue!(loc, val)
          : undefined,
        onApply: (val) => params.onApply(loc, val),
      }));

      await translateMissingBatch({
        groupKey: params.groupKey,
        sourceLang: params.sourceLang,
        entries,
      });
    },
    [translateMissingBatch]
  );

  return {
    loadingKey,
    batchLoadingGroup,
    popover,
    errorState,
    batchFeedback,
    translateSingle,
    translateMissing,
    translateMissingBatch,
    dismissPopover,
    clearError,
    clearFeedback,
  };
}

export interface AiFieldTranslateButtonProps {
  aiEnabled: boolean;
  sourceEmpty: boolean;
  sourceLang: string;
  targetLang: string;
  adminLanguage?: AdminLanguage;
  fieldLabel: string;
  isLoading?: boolean;
  isActive?: boolean;
  disabled?: boolean;
  multiline?: boolean;
  onClick: () => void;
}

/**
 * Compact inline "AI" trigger button placed on the right edge inside a target language field.
 */
export function AiFieldTranslateButton({
  aiEnabled,
  sourceEmpty,
  sourceLang,
  targetLang,
  adminLanguage = "en",
  fieldLabel,
  isLoading = false,
  isActive = false,
  disabled = false,
  multiline = false,
  onClick,
}: AiFieldTranslateButtonProps) {
  const isSv = adminLanguage === "sv";
  const direction = formatDirectionLabel(sourceLang, targetLang);
  const sourceName = getAdminLanguageLabel(sourceLang, adminLanguage);
  const isDisabled = disabled || !aiEnabled || sourceEmpty || isLoading;

  const title = !aiEnabled
    ? isSv
      ? "AI-översättning är inaktiverad eller saknar API-nyckel i Inställningar."
      : "AI translation is disabled or missing an API key in Settings."
    : sourceEmpty
      ? isSv
        ? `Skriv text på ${sourceName} först innan du översätter.`
        : `Enter text in ${sourceName} first before translating.`
      : isSv
        ? `AI-översätt ${direction}`
        : `AI translate ${direction}`;

  return (
    <button
      type="button"
      disabled={isDisabled}
      onClick={onClick}
      title={title}
      aria-label={`${isSv ? "AI-översätt" : "AI translate"} ${fieldLabel} (${direction})`}
      aria-pressed={isActive}
      className={cn(
        "shrink-0 inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-medium transition select-none",
        multiline ? "m-1.5 self-start" : "mr-1.5",
        isActive
          ? "border-emerald-500/60 bg-emerald-500/15 text-emerald-300 hover:bg-emerald-500/20 cursor-pointer"
          : isDisabled
            ? "border-slate-800 bg-slate-900/50 text-slate-500 opacity-55 cursor-not-allowed"
            : "border-slate-700/90 bg-slate-900 text-sky-300 hover:border-sky-500/60 hover:bg-sky-500/10 cursor-pointer"
      )}
    >
      {isLoading ? (
        <Loader2 className="w-3 h-3 animate-spin" />
      ) : (
        <Sparkles className="w-3 h-3" />
      )}
      <span className="hidden sm:inline">AI</span>
    </button>
  );
}

export interface AiTranslateMissingButtonProps {
  aiEnabled: boolean;
  sourceEmpty: boolean;
  hasMissingTargets: boolean;
  sourceLang: string;
  adminLanguage?: AdminLanguage;
  label?: string;
  missingCount?: number;
  isLoading?: boolean;
  disabled?: boolean;
  onClick: () => void;
}

/**
 * Group-level or page-level button that translates only currently empty target language fields.
 */
export function AiTranslateMissingButton({
  aiEnabled,
  sourceEmpty,
  hasMissingTargets,
  sourceLang,
  adminLanguage = "en",
  label,
  missingCount,
  isLoading = false,
  disabled = false,
  onClick,
}: AiTranslateMissingButtonProps) {
  const isSv = adminLanguage === "sv";
  const sourceName = getAdminLanguageLabel(sourceLang, adminLanguage);
  const isDisabled =
    disabled || !aiEnabled || sourceEmpty || !hasMissingTargets || isLoading;

  const defaultLabel = isSv ? "Översätt saknade" : "Translate missing";
  const buttonText = label || defaultLabel;
  const displayLabel =
    !isLoading && typeof missingCount === "number" && missingCount > 0
      ? `${buttonText} (${missingCount})`
      : isLoading
        ? isSv
          ? "Översätter..."
          : "Translating..."
        : buttonText;

  const title = !aiEnabled
    ? isSv
      ? "AI-översättning är inaktiverad eller saknar API-nyckel i Inställningar."
      : "AI translation is disabled or missing an API key in Settings."
    : sourceEmpty
      ? isSv
        ? `Skriv källtext på ${sourceName} först.`
        : `Enter source text in ${sourceName} first.`
      : !hasMissingTargets
        ? isSv
          ? "Alla målfält är redan ifyllda."
          : "All target fields already have text."
        : isSv
          ? `Fyll endast tomma målfält från ${sourceName} i ett gemensamt AI-anrop.`
          : `Fill only empty target fields from ${sourceName} in a single AI request.`;

  return (
    <Button
      type="button"
      variant="adminOutline"
      size="xs"
      disabled={isDisabled}
      onClick={onClick}
      title={title}
      className="gap-1.5"
    >
      {isLoading ? (
        <Loader2 className="w-3 h-3 animate-spin text-sky-400" />
      ) : (
        <Languages className="w-3 h-3 text-sky-400" />
      )}
      <span>{displayLabel}</span>
    </Button>
  );
}

export interface AiFieldSuggestionsPopoverProps {
  popover: ActiveStructuredPopoverState | null;
  errorState: StructuredErrorState | null;
  fieldKey: string;
  adminLanguage?: AdminLanguage;
  multiline?: boolean;
  isSlug?: boolean;
  charLimit?: number;
  hasExistingValue?: boolean;
  validateValue?: (value: string) => { isValid: boolean; error: string | null };
  onApply: (value: string) => void;
  onDismiss: () => void;
  onRetry?: (payload: TranslateSingleParams) => void;
}

/**
 * Compact popover rendered directly beneath a structured admin field.
 * Persists List/Arrows view preference separately for singleline (default "list")
 * and multiline (default "arrows") fields in localStorage.
 */
export function AiFieldSuggestionsPopover({
  popover,
  errorState,
  fieldKey,
  adminLanguage = "en",
  multiline = false,
  isSlug = false,
  charLimit,
  hasExistingValue = false,
  validateValue,
  onApply,
  onDismiss,
  onRetry,
}: AiFieldSuggestionsPopoverProps) {
  const isSv = adminLanguage === "sv";
  const [viewMode, setViewMode] = useState<OverlayViewMode>(() =>
    getDefaultAdminAiViewMode(multiline)
  );
  const [activeIndex, setActiveIndex] = useState(0);

  const isPopoverOpen = popover?.key === fieldKey;
  const isErrorOpen = errorState?.key === fieldKey;

  useEffect(() => {
    setViewMode(readStoredAdminAiViewMode(multiline));
  }, [multiline]);

  useEffect(() => {
    if (isPopoverOpen) {
      setActiveIndex(0);
    }
  }, [isPopoverOpen, popover?.candidates]);

  useEffect(() => {
    if (!isPopoverOpen && !isErrorOpen) {
      return;
    }
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        onDismiss();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isPopoverOpen, isErrorOpen, onDismiss]);

  if (isErrorOpen && errorState) {
    return (
      <div
        role="alert"
        className="mt-1.5 rounded-xl border border-rose-500/40 bg-rose-950/30 p-2.5 text-xs text-rose-200 flex flex-wrap items-center justify-between gap-2"
      >
        <div className="flex items-start gap-2 min-w-0 flex-1">
          <AlertTriangle className="w-3.5 h-3.5 text-rose-400 shrink-0 mt-0.5" />
          <span className="leading-snug break-words">{errorState.message}</span>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          {onRetry && (
            <Button
              type="button"
              variant="adminSecondary"
              size="xs"
              onClick={() => onRetry(errorState.retryPayload)}
              className="gap-1"
            >
              <RotateCcw className="w-3 h-3" />
              <span>{isSv ? "Försök igen" : "Try again"}</span>
            </Button>
          )}
          <button
            type="button"
            onClick={onDismiss}
            aria-label={isSv ? "Stäng felmeddelande" : "Dismiss error"}
            className="p-1 text-rose-300 hover:text-white cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    );
  }

  if (!isPopoverOpen || !popover || popover.candidates.length === 0) {
    return null;
  }

  const handleSelectViewMode = (mode: OverlayViewMode) => {
    setViewMode(mode);
    writeStoredAdminAiViewMode(mode, multiline);
  };

  const candidates = popover.candidates;
  const safeIndex = Math.min(activeIndex, candidates.length - 1);
  const activeCandidate = candidates[safeIndex];
  const direction = formatDirectionLabel(popover.sourceLang, popover.targetLang);
  const providerLabel = PROVIDER_LABELS[popover.provider] || popover.provider;
  const providerMeta = popover.model
    ? `${providerLabel} · ${popover.model}`
    : providerLabel;

  const renderCharCounter = (val: string) => {
    if (!charLimit) return null;
    const over = val.length > charLimit;
    const near = !over && val.length >= Math.floor(charLimit * 0.85);
    return (
      <span
        className={cn(
          "text-[10px] font-mono",
          over
            ? "text-rose-400 font-semibold"
            : near
              ? "text-amber-400"
              : "text-slate-500"
        )}
      >
        {val.length}/{charLimit}
      </span>
    );
  };

  const checkValidation = (val: string) =>
    validateValue ? validateValue(val) : { isValid: true, error: null };

  return (
    <div
      role="region"
      aria-label={isSv ? "AI-översättningsförslag" : "AI translation suggestions"}
      className="mt-1.5 z-20 rounded-xl border border-sky-500/40 bg-slate-900/95 p-3 shadow-2xl space-y-2.5"
    >
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <Sparkles className="w-3.5 h-3.5 text-sky-400 shrink-0" />
          <span className="text-[11px] font-semibold text-white truncate">
            {candidates.length} {isSv ? "förslag" : "suggestions"} ({direction})
          </span>
          {hasExistingValue && (
            <Badge
              variant="outline"
              className="text-[9px] py-0 px-1.5 text-amber-300 border-amber-500/40 bg-amber-500/10"
            >
              {isSv ? "Ersätter text" : "Replaces text"}
            </Badge>
          )}
        </div>

        <div className="flex items-center gap-1 shrink-0">
          {candidates.length > 1 && (
            <>
              <button
                type="button"
                onClick={() => handleSelectViewMode("list")}
                className={cn(
                  "rounded px-1.5 py-0.5 text-[10px] font-medium cursor-pointer transition",
                  viewMode === "list"
                    ? "bg-sky-500/20 text-sky-300"
                    : "text-slate-400 hover:text-white"
                )}
              >
                {isSv ? "Lista" : "List"}
              </button>
              <button
                type="button"
                onClick={() => handleSelectViewMode("arrows")}
                className={cn(
                  "rounded px-1.5 py-0.5 text-[10px] font-medium cursor-pointer transition",
                  viewMode === "arrows"
                    ? "bg-sky-500/20 text-sky-300"
                    : "text-slate-400 hover:text-white"
                )}
              >
                {isSv ? "Pilar" : "Arrows"}
              </button>
            </>
          )}
          <button
            type="button"
            onClick={onDismiss}
            className="p-0.5 text-slate-400 hover:text-white cursor-pointer"
            aria-label={isSv ? "Stäng förslag" : "Dismiss suggestions"}
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Body */}
      {viewMode === "list" ? (
        <div className="space-y-1.5">
          {candidates.map((cand, idx) => {
            const label = resolveCandidateLabel(cand.style, idx, isSv);
            const validation = checkValidation(cand.text);
            return (
              <div
                key={`${cand.text}-${idx}`}
                className="flex items-center justify-between gap-2 rounded-lg border border-slate-800 bg-slate-950/90 px-2.5 py-2"
              >
                <div className="min-w-0 space-y-0.5 flex-1">
                  <div className="flex items-center gap-1.5">
                    <span className="text-[10px] font-medium text-sky-400">
                      {label}
                    </span>
                    {renderCharCounter(cand.text)}
                  </div>
                  <p
                    className={cn(
                      "text-xs text-slate-200 break-words whitespace-pre-wrap",
                      isSlug && "font-mono text-sky-300"
                    )}
                  >
                    {cand.text}
                  </p>
                  {!validation.isValid && validation.error && (
                    <p className="text-[10px] text-rose-400">
                      {validation.error}
                    </p>
                  )}
                </div>
                <Button
                  type="button"
                  variant="adminSecondary"
                  size="xs"
                  disabled={!validation.isValid}
                  onClick={() => onApply(cand.text)}
                  className="shrink-0"
                >
                  {hasExistingValue
                    ? isSv
                      ? "Ersätt"
                      : "Replace"
                    : isSv
                      ? "Välj"
                      : "Select"}
                </Button>
              </div>
            );
          })}
        </div>
      ) : (
        activeCandidate && (() => {
          const validation = checkValidation(activeCandidate.text);
          const activeLabel = resolveCandidateLabel(
            activeCandidate.style,
            safeIndex,
            isSv
          );
          return (
            <div className="space-y-2">
              {candidates.length > 1 && (
                <div className="flex items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    {candidates.map((cand, idx) => (
                      <button
                        key={`${cand.text}-tab-${idx}`}
                        type="button"
                        onClick={() => setActiveIndex(idx)}
                        className={cn(
                          "rounded-md px-2 py-0.5 text-[10px] font-medium border cursor-pointer transition",
                          idx === safeIndex
                            ? "border-sky-500/60 bg-sky-500/15 text-sky-200"
                            : "border-slate-800 bg-slate-950/70 text-slate-400 hover:text-slate-200"
                        )}
                      >
                        {resolveCandidateLabel(cand.style, idx, isSv)}
                      </button>
                    ))}
                  </div>
                  <div className="flex items-center gap-1 text-[10px] text-slate-400 shrink-0">
                    <button
                      type="button"
                      onClick={() =>
                        setActiveIndex(
                          (safeIndex - 1 + candidates.length) %
                            candidates.length
                        )
                      }
                      className="rounded border border-slate-700 p-0.5 hover:bg-slate-800 cursor-pointer"
                      aria-label={
                        isSv ? "Föregående förslag" : "Previous suggestion"
                      }
                    >
                      <ChevronLeft className="w-3 h-3" />
                    </button>
                    <span className="font-mono px-1">
                      {safeIndex + 1}/{candidates.length}
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        setActiveIndex((safeIndex + 1) % candidates.length)
                      }
                      className="rounded border border-slate-700 p-0.5 hover:bg-slate-800 cursor-pointer"
                      aria-label={isSv ? "Nästa förslag" : "Next suggestion"}
                    >
                      <ChevronRight className="w-3 h-3" />
                    </button>
                  </div>
                </div>
              )}

              <div className="rounded-lg border border-slate-800 bg-slate-950/90 p-2.5 space-y-1.5">
                <p
                  className={cn(
                    "text-xs text-slate-100 leading-relaxed whitespace-pre-wrap break-words",
                    isSlug && "font-mono text-sky-300"
                  )}
                >
                  {activeCandidate.text}
                </p>
                {!validation.isValid && validation.error && (
                  <p className="text-[10px] text-rose-400">
                    {validation.error}
                  </p>
                )}
                <div className="flex items-center justify-between pt-1">
                  <div>{renderCharCounter(activeCandidate.text)}</div>
                  <Button
                    type="button"
                    variant="adminPrimary"
                    size="xs"
                    disabled={!validation.isValid}
                    onClick={() => onApply(activeCandidate.text)}
                    className="gap-1"
                  >
                    <Check className="w-3 h-3" />
                    <span>
                      {hasExistingValue
                        ? isSv
                          ? "Ersätt"
                          : "Replace"
                        : isSv
                          ? "Använd"
                          : "Apply"}{" "}
                      ({activeLabel})
                    </span>
                  </Button>
                </div>
              </div>
            </div>
          );
        })()
      )}

      {/* Subtle provider footer */}
      <div className="flex items-center justify-end text-[10px] text-slate-500 font-mono">
        {providerMeta}
      </div>
    </div>
  );
}
