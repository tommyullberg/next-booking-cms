import { sanitizeRichTextHtml } from "@cms/components/rich-text/sanitizer";
import { SupportedLocale } from "@cms/constants/languages";
import {
  TranslationCandidate,
  TranslationFormat,
  TranslationRequest,
} from "./types";

export const TRANSLATION_LANGUAGE_NAMES: Record<SupportedLocale, string> = {
  sv: "Swedish",
  en: "English",
  de: "German",
  fi: "Finnish",
  no: "Norwegian",
  da: "Danish",
};

export function getTranslationLanguageName(locale: string): string {
  const normalized = locale.trim().toLowerCase() as SupportedLocale;
  return TRANSLATION_LANGUAGE_NAMES[normalized] || locale;
}

export function normalizeVariantCount(value?: number): 1 | 3 {
  return value === 1 ? 1 : 3;
}

/**
 * Builds structured system and user prompts for hospitality/holiday-rental translation.
 */
export function buildTranslationPrompts(req: TranslationRequest): {
  systemPrompt: string;
  userPrompt: string;
} {
  const sourceName = getTranslationLanguageName(req.sourceLang);
  const targetName = getTranslationLanguageName(req.targetLang);
  const format: TranslationFormat =
    req.format === "richtext" ? "richtext" : "plain";
  const variantCount = normalizeVariantCount(req.variantCount);

  const formatInstructions =
    format === "richtext"
      ? [
          "The input is HTML rich text.",
          "Preserve all allowed HTML tags (<p>, <h2>, <h3>, <strong>, <em>, <u>, <ul>, <ol>, <li>, <br>, <a>) and overall structure.",
          "Do NOT invent, add, or remove <a> links that were not present in the source HTML.",
          "DO translate the visible link text inside existing <a>...</a> tags into the target language, while keeping ALL HTML attributes (href, data-cms-link-type, data-page-id, data-page-locale, target, rel) completely intact and untranslated.",
        ].join(" ")
      : "The input is plain text. Preserve line breaks and punctuation naturally. Do not add HTML tags or markdown formatting.";

  const variantInstructions =
    variantCount === 1
      ? 'Return exactly 1 candidate. Omit "style" unless a specific tone label is genuinely helpful.'
      : 'Return between 1 and 3 genuinely distinct, natural alternatives (up to 3 maximum). Include a short 1-2 word "style" label (for example "natural", "inviting", "concise", or "formal") ONLY when a candidate genuinely has a distinct tone or style; omit "style" when no clear style distinction applies. For short titles, single words, or phrases where only 1 or 2 natural translations exist, return ONLY 1 or 2 candidates instead of padding with near-identical duplicates.';

  const systemPrompt = [
    "You are an expert hospitality and holiday-rental website translator.",
    `Translate accurately and naturally from ${sourceName} into ${targetName}, preserving tone, meaning, numbers, and proper nouns.`,
    formatInstructions,
    variantInstructions,
    'Respond with valid JSON ONLY matching this exact schema: { "candidates": [ { "text": "...", "style": "optional short label" } ] }. Omit "style" if no clear style distinction applies. Do not include any preamble, explanations, or markdown code fences.',
  ].join(" ");

  const userPrompt = `Source language: ${sourceName} (${req.sourceLang})
Target language: ${targetName} (${req.targetLang})
Format: ${format}
Requested candidates: ${variantCount}

Text to translate:
${req.text}`;

  return { systemPrompt, userPrompt };
}

function stripMarkdownCodeFences(input: string): string {
  const trimmed = input.trim();
  const fencedMatch = trimmed.match(/^```(?:json)?\s*\r?\n?([\s\S]*?)\r?\n?```$/i);
  if (fencedMatch && typeof fencedMatch[1] === "string") {
    return fencedMatch[1].trim();
  }
  return trimmed;
}

function normalizeCandidateText(
  text: string,
  format: TranslationFormat
): string {
  const trimmed = text.trim();
  if (!trimmed) {
    return "";
  }
  if (format === "richtext") {
    return sanitizeRichTextHtml(trimmed).trim();
  }
  return trimmed;
}

const MAX_CANDIDATE_STYLE_LENGTH = 28;
const PLACEHOLDER_STYLE_VALUES = new Set([
  "optional",
  "optional short label",
  "none",
  "n/a",
  "default",
  "null",
  "undefined",
  "style",
]);

function sanitizeCandidateStyle(raw: unknown): string | undefined {
  if (typeof raw !== "string") {
    return undefined;
  }
  const cleaned = raw
    .replace(/<[^>]*>/g, " ")
    .replace(/[\u0000-\u001F\u007F]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (!cleaned) {
    return undefined;
  }
  if (PLACEHOLDER_STYLE_VALUES.has(cleaned.toLowerCase())) {
    return undefined;
  }
  return cleaned.length > MAX_CANDIDATE_STYLE_LENGTH
    ? cleaned.slice(0, MAX_CANDIDATE_STYLE_LENGTH).trim()
    : cleaned;
}

function pushUniqueCandidate(
  target: TranslationCandidate[],
  seen: Set<string>,
  rawText: string,
  style: string | undefined,
  format: TranslationFormat
): void {
  const cleanText = normalizeCandidateText(rawText, format);
  if (!cleanText) {
    return;
  }
  const dedupeKey =
    format === "plain"
      ? cleanText.replace(/\s+/g, " ").toLowerCase()
      : cleanText;
  if (seen.has(dedupeKey)) {
    return;
  }
  seen.add(dedupeKey);
  target.push({
    text: cleanText,
    ...(style ? { style } : {}),
  });
}

/**
 * Parses model JSON output into sanitized, deduplicated translation candidates.
 * Falls back safely to a single plain-text candidate if JSON parsing fails.
 */
export function parseTranslationCandidates(
  rawText: string,
  format: TranslationFormat,
  maxCandidates: number
): TranslationCandidate[] {
  const limit = Math.max(1, Math.min(Math.floor(maxCandidates) || 1, 3));
  const stripped = stripMarkdownCodeFences(rawText || "");
  if (!stripped) {
    return [];
  }

  const results: TranslationCandidate[] = [];
  const seen = new Set<string>();

  try {
    const parsed: unknown = JSON.parse(stripped);
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
      const record = parsed as Record<string, unknown>;
      if (Array.isArray(record.candidates)) {
        for (const item of record.candidates) {
          if (typeof item === "string") {
            pushUniqueCandidate(results, seen, item, undefined, format);
          } else if (item && typeof item === "object") {
            const candidateObj = item as Record<string, unknown>;
            const textVal =
              typeof candidateObj.text === "string"
                ? candidateObj.text
                : typeof candidateObj.translation === "string"
                ? candidateObj.translation
                : "";
            const styleVal = sanitizeCandidateStyle(
              candidateObj.style ?? candidateObj.label
            );
            if (textVal) {
              pushUniqueCandidate(results, seen, textVal, styleVal, format);
            }
          }
          if (results.length >= limit) {
            break;
          }
        }
      } else {
        const singleVal =
          typeof record.text === "string"
            ? record.text
            : typeof record.translation === "string"
            ? record.translation
            : "";
        if (singleVal) {
          const singleStyle = sanitizeCandidateStyle(
            record.style ?? record.label
          );
          pushUniqueCandidate(results, seen, singleVal, singleStyle, format);
        }
      }
    } else if (Array.isArray(parsed)) {
      for (const item of parsed) {
        if (typeof item === "string") {
          pushUniqueCandidate(results, seen, item, undefined, format);
        } else if (item && typeof item === "object") {
          const candidateObj = item as Record<string, unknown>;
          const textVal =
            typeof candidateObj.text === "string"
              ? candidateObj.text
              : typeof candidateObj.translation === "string"
              ? candidateObj.translation
              : "";
          const styleVal = sanitizeCandidateStyle(
            candidateObj.style ?? candidateObj.label
          );
          if (textVal) {
            pushUniqueCandidate(results, seen, textVal, styleVal, format);
          }
        }
        if (results.length >= limit) {
          break;
        }
      }
    }
  } catch {
    pushUniqueCandidate(results, seen, stripped, undefined, format);
  }

  return results.slice(0, limit);
}

export const DEFAULT_AI_REQUEST_TIMEOUT_MS = 35000;
export const MIN_AI_REQUEST_TIMEOUT_MS = 5000;
export const MAX_AI_REQUEST_TIMEOUT_MS = 140000;

/**
 * Clamps a requested upstream AI timeout into the safe supported range.
 */
export function resolveTimeoutMs(value?: number): number {
  if (typeof value !== "number" || !Number.isFinite(value)) {
    return DEFAULT_AI_REQUEST_TIMEOUT_MS;
  }
  return Math.max(
    MIN_AI_REQUEST_TIMEOUT_MS,
    Math.min(Math.round(value), MAX_AI_REQUEST_TIMEOUT_MS)
  );
}

/**
 * Detects whether an upstream fetch error represents a request timeout or abort.
 */
export function isTimeoutError(err: unknown): boolean {
  if (!(err instanceof Error)) {
    return false;
  }
  return (
    err.name === "TimeoutError" ||
    err.name === "AbortError" ||
    /timeout/i.test(err.message)
  );
}

/**
 * Redacts the raw API key from any upstream error message to avoid leaking secrets.
 */
export function redactSecret(message: string, apiKey?: string): string {
  const safe = message.trim();
  if (!apiKey || !apiKey.trim()) {
    return safe;
  }
  return safe.split(apiKey.trim()).join("[REDACTED]");
}
