"use client";

import React, { useEffect, useState } from "react";
import { Check, ChevronLeft, ChevronRight, Sparkles, X } from "lucide-react";
import { Badge, Button, IconButton } from "@cms/components/ui";
import { RichTextRenderer } from "@cms/components/rich-text/rich-text-renderer";
import { PageLinkMap } from "@cms/components/rich-text/link-types";
import {
  AiTranslationProvider,
  TranslationCandidate,
} from "@cms/ai/types";
import { TextFieldVariant } from "@cms/components/rich-text/types";

export interface TranslationCandidatesPanelProps {
  directionLabel: string;
  directionShort?: string;
  provider: AiTranslationProvider;
  model?: string;
  candidates: TranslationCandidate[];
  format: "plain" | "richtext";
  variant?: TextFieldVariant;
  pageLinkMap?: PageLinkMap;
  isSvAdmin: boolean;
  onApply: (candidate: TranslationCandidate) => void;
  onDismiss: () => void;
  disabled?: boolean;
}

export const CANDIDATES_VIEW_MODE_STORAGE_KEY = "cms_ai_candidates_view_mode";
export const CANDIDATES_SINGLELINE_VIEW_MODE_STORAGE_KEY =
  "cms_ai_candidates_view_mode_singleline";

export type OverlayViewMode = "arrows" | "list";

function resolveCandidatesViewModeStorageKey(
  variant?: TextFieldVariant
): string {
  return variant === "singleline"
    ? CANDIDATES_SINGLELINE_VIEW_MODE_STORAGE_KEY
    : CANDIDATES_VIEW_MODE_STORAGE_KEY;
}

function getDefaultCandidatesViewMode(
  variant?: TextFieldVariant
): OverlayViewMode {
  return variant === "singleline" ? "list" : "arrows";
}

/**
 * Reads the persisted candidates overlay view mode safely for SSR environments.
 * Defaults to "list" for singleline fields and "arrows" for multiline/richtext.
 */
export function readStoredCandidatesViewMode(
  variant?: TextFieldVariant
): OverlayViewMode {
  const defaultMode = getDefaultCandidatesViewMode(variant);
  if (typeof window === "undefined") {
    return defaultMode;
  }
  try {
    const key = resolveCandidatesViewModeStorageKey(variant);
    const stored = window.localStorage.getItem(key);
    if (stored === "list" || stored === "arrows") {
      return stored;
    }
  } catch {
    // Ignore storage access errors (e.g. private browsing restrictions).
  }
  return defaultMode;
}

/**
 * Persists the editor's preferred candidates overlay view mode in localStorage.
 */
export function writeStoredCandidatesViewMode(
  mode: OverlayViewMode,
  variant?: TextFieldVariant
): void {
  if (typeof window === "undefined") {
    return;
  }
  try {
    const key = resolveCandidatesViewModeStorageKey(variant);
    window.localStorage.setItem(key, mode);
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

/**
 * Resolves a candidate's display label honestly from the AI-provided style/label.
 * Falls back to "Alt. {n}" when no genuine style distinction was provided.
 */
export function resolveCandidateLabel(
  style: string | undefined,
  index: number,
  isSvAdmin: boolean
): string {
  const trimmed = (style || "").trim();
  if (!trimmed) {
    return `Alt. ${index + 1}`;
  }

  const normalized = trimmed.toLowerCase();
  if (normalized === "natural") {
    return isSvAdmin ? "Naturlig" : "Natural";
  }
  if (normalized === "inviting") {
    return isSvAdmin ? "Inbjudande" : "Inviting";
  }
  if (normalized === "concise") {
    return isSvAdmin ? "Kortfattad" : "Concise";
  }
  if (normalized === "formal") {
    return isSvAdmin ? "Formell" : "Formal";
  }
  if (normalized === "friendly") {
    return isSvAdmin ? "Vänlig" : "Friendly";
  }
  if (normalized === "deepl") {
    return "DeepL";
  }

  return trimmed.charAt(0).toUpperCase() + trimmed.slice(1);
}

/**
 * Target-panel overlay (Alt 3) presenting 1-3 AI translation suggestions directly
 * inside the target language panel while keeping the source editor unobstructed.
 */
export function TranslationCandidatesPanel({
  directionLabel,
  directionShort,
  provider,
  model,
  candidates,
  format,
  variant,
  pageLinkMap,
  isSvAdmin,
  onApply,
  onDismiss,
  disabled = false,
}: TranslationCandidatesPanelProps) {
  const [viewMode, setViewMode] = useState<OverlayViewMode>(() =>
    getDefaultCandidatesViewMode(variant)
  );
  const [activeIndex, setActiveIndex] = useState<number>(0);

  useEffect(() => {
    setViewMode(readStoredCandidatesViewMode(variant));
  }, [variant]);

  const handleSelectViewMode = (mode: OverlayViewMode) => {
    setViewMode(mode);
    writeStoredCandidatesViewMode(mode, variant);
  };

  if (candidates.length === 0) {
    return null;
  }

  const safeIndex = Math.min(activeIndex, candidates.length - 1);
  const activeCandidate = candidates[safeIndex];
  const providerLabel = PROVIDER_LABELS[provider] || provider;
  const providerMeta = model ? `${providerLabel} · ${model}` : providerLabel;
  const headingText = `${candidates.length} ${
    isSvAdmin ? "förslag" : "suggestions"
  } (${directionShort || directionLabel})`;

  const handlePrev = () => {
    setActiveIndex((prev) =>
      prev <= 0 ? candidates.length - 1 : prev - 1
    );
  };

  const handleNext = () => {
    setActiveIndex((prev) =>
      prev >= candidates.length - 1 ? 0 : prev + 1
    );
  };

  const renderCandidateBody = (candidate: TranslationCandidate) => {
    if (format === "richtext") {
      return (
        <RichTextRenderer
          content={candidate.text}
          pageLinkMap={pageLinkMap}
          className="cms-rich-text-compact"
        />
      );
    }
    return (
      <div className="whitespace-pre-wrap break-words text-xs leading-snug text-slate-200">
        {candidate.text}
      </div>
    );
  };

  return (
    <div
      className="absolute inset-0 z-20 flex flex-col rounded-xl border border-sky-500/40 bg-slate-950 p-3 shadow-xl"
      role="region"
      aria-label={isSvAdmin ? "Översättningsförslag" : "Translation suggestions"}
    >
      {/* Overlay Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 pb-2 mb-2 border-b border-slate-800 shrink-0">
        <div className="flex items-center gap-1.5 min-w-0">
          <Sparkles className="w-3.5 h-3.5 text-sky-400 shrink-0" />
          <span className="text-[11px] font-semibold text-white truncate">
            {headingText}
          </span>
          <Badge
            variant="adminMuted"
            size="xs"
            title={providerMeta}
            className="hidden sm:inline-flex font-mono"
          >
            {providerLabel}
          </Badge>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {candidates.length > 1 && (
            <div className="inline-flex rounded-md border border-slate-800 bg-slate-900 p-0.5">
              <button
                type="button"
                onClick={() => handleSelectViewMode("arrows")}
                className={`px-2 py-0.5 text-[10px] font-medium rounded transition cursor-pointer ${
                  viewMode === "arrows"
                    ? "bg-sky-600 text-white"
                    : "text-slate-400 hover:text-slate-200"
                }`}
              >
                {isSvAdmin ? "Pilar" : "Arrows"}
              </button>
              <button
                type="button"
                onClick={() => handleSelectViewMode("list")}
                className={`px-2 py-0.5 text-[10px] font-medium rounded transition cursor-pointer ${
                  viewMode === "list"
                    ? "bg-sky-600 text-white"
                    : "text-slate-400 hover:text-slate-200"
                }`}
              >
                {isSvAdmin ? "Lista" : "List"}
              </button>
            </div>
          )}

          <IconButton
            type="button"
            variant="ghost"
            size="xs"
            aria-label={isSvAdmin ? "Stäng förslag" : "Dismiss suggestions"}
            onClick={onDismiss}
            className="text-slate-400 hover:bg-slate-800 hover:text-white"
          >
            <X className="w-3.5 h-3.5" />
          </IconButton>
        </div>
      </div>

      {/* View Mode Body */}
      {viewMode === "list" ? (
        <div className="flex-1 min-h-0 overflow-y-auto space-y-2 pr-1">
          {candidates.map((candidate, index) => {
            const label = resolveCandidateLabel(
              candidate.style,
              index,
              isSvAdmin
            );
            return (
              <div
                key={`${candidate.style || "alt"}-${index}`}
                className="rounded-md border border-slate-800 bg-slate-900/90 p-2.5 space-y-1.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <Badge variant="adminMuted" size="xs">
                    {label}
                  </Badge>
                  <Button
                    type="button"
                    variant="adminPrimary"
                    size="xs"
                    disabled={disabled}
                    onClick={() => onApply(candidate)}
                    className="h-6 px-2.5 text-[11px]"
                  >
                    <Check className="w-3 h-3" />
                    <span>{isSvAdmin ? "Använd" : "Apply"}</span>
                  </Button>
                </div>

                {renderCandidateBody(candidate)}
              </div>
            );
          })}
        </div>
      ) : (
        <div className="flex-1 min-h-0 flex flex-col justify-between gap-2">
          <div className="flex flex-wrap items-center justify-between gap-2 shrink-0">
            <div className="flex flex-wrap items-center gap-1">
              {candidates.map((candidate, index) => {
                const label = resolveCandidateLabel(
                  candidate.style,
                  index,
                  isSvAdmin
                );
                return (
                  <button
                    key={`${candidate.style || "alt"}-pill-${index}`}
                    type="button"
                    onClick={() => setActiveIndex(index)}
                    className={`px-2 py-0.5 rounded text-[10px] font-medium border transition cursor-pointer ${
                      index === safeIndex
                        ? "border-sky-500/60 bg-sky-500/20 text-sky-200"
                        : "border-slate-800 bg-slate-900 text-slate-400 hover:text-slate-200"
                    }`}
                  >
                    {label}
                  </button>
                );
              })}
            </div>

            <div className="flex items-center gap-1">
              <button
                type="button"
                aria-label={
                  isSvAdmin ? "Föregående förslag" : "Previous suggestion"
                }
                onClick={handlePrev}
                className="p-1 rounded border border-slate-800 bg-slate-900 text-slate-300 hover:bg-slate-800 hover:text-white cursor-pointer"
              >
                <ChevronLeft className="w-3 h-3" />
              </button>
              <span className="text-[10px] font-mono text-slate-400 px-1 min-w-[2.25rem] text-center">
                {safeIndex + 1} / {candidates.length}
              </span>
              <button
                type="button"
                aria-label={isSvAdmin ? "Nästa förslag" : "Next suggestion"}
                onClick={handleNext}
                className="p-1 rounded border border-slate-800 bg-slate-900 text-slate-300 hover:bg-slate-800 hover:text-white cursor-pointer"
              >
                <ChevronRight className="w-3 h-3" />
              </button>
            </div>
          </div>

          <div className="flex-1 min-h-0 overflow-y-auto rounded-md border border-slate-800 bg-slate-900/80 p-2.5">
            {activeCandidate && renderCandidateBody(activeCandidate)}
          </div>

          {activeCandidate && (
            <div className="flex justify-end shrink-0">
              <Button
                type="button"
                variant="adminPrimary"
                size="xs"
                disabled={disabled}
                onClick={() => onApply(activeCandidate)}
                className="h-7 px-3 text-xs"
              >
                <Check className="w-3.5 h-3.5" />
                <span>
                  {isSvAdmin ? "Använd" : "Apply"} (
                  {resolveCandidateLabel(
                    activeCandidate.style,
                    safeIndex,
                    isSvAdmin
                  )}
                  )
                </span>
              </Button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
