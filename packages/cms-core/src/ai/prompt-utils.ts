import { sanitizeRichTextHtml } from "@cms/components/rich-text/sanitizer";
import { SupportedLocale } from "@cms/constants/languages";
import { cleanSlugInput } from "@cms/utils/slug";
import {
  BatchTranslationItem,
  BatchTranslationRequest,
  TranslationCandidate,
  TranslationFieldContext,
  TranslationFormat,
  TranslationRequest,
} from "./types";

export const ALLOWED_TRANSLATION_FIELD_CONTEXTS: readonly TranslationFieldContext[] =
  [
    "general",
    "section-name",
    "page-title",
    "link-text",
    "slug",
    "meta-title",
    "meta-description",
  ] as const;

const ALLOWED_FIELD_CONTEXT_SET = new Set<string>(
  ALLOWED_TRANSLATION_FIELD_CONTEXTS
);

export function isTranslationFieldContext(
  value: unknown
): value is TranslationFieldContext {
  return typeof value === "string" && ALLOWED_FIELD_CONTEXT_SET.has(value);
}

const FIELD_CONTEXT_INSTRUCTIONS: Partial<
  Record<TranslationFieldContext, string>
> = {
  slug: "The input is a website URL path slug or page title to convert into a URL slug. Return short, SEO-friendly URL slugs in the target language using only lowercase ASCII letters (a-z), digits (0-9), hyphens (-), and forward slashes (/) for path segments. CRITICAL: If the input contains slash-separated subdirectories (for example 'boenden/sjostugan' or 'a/b/c'), preserve the exact same number of '/' path segments and translate every directory and page segment into the target language (for example 'accommodations/lake-cottage' or 'unterkuenfte/seehuette'). Keep proper nouns and property/brand names (e.g. 'Strandvillan', 'Gotland') verbatim without dropping suffixes or translating them unless the reference page title for the target language explicitly uses a different name. When reference page titles are provided, use them to identify proper nouns and align the page segment with the target language's title. Transliterate non-ASCII letters (such as å/ä->a, ö/ø->o, ü->u, ß->ss), and omit leading/trailing slashes and punctuation.",
  "section-name":
    "The input is a short top-level navigation menu section name (1-3 words). Return concise, natural navigation labels with no HTML.",
  "page-title":
    "The input is a webpage headline/title. Keep translations natural, clear, and concise on a single line with no HTML.",
  "link-text":
    "The input is a short navigation menu link label. Keep translations brief and scannable on a single line with no HTML.",
  "meta-title":
    "The input is an SEO meta title for search engines. Keep each suggestion plain text on a single line, ideally 60 characters or fewer.",
  "meta-description":
    "The input is an SEO meta description for search engines. Keep each suggestion compelling, plain text only (no HTML), and ideally 160 characters or fewer.",
};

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

  const contextInstruction =
    format === "plain" && req.fieldContext
      ? FIELD_CONTEXT_INSTRUCTIONS[req.fieldContext]
      : undefined;

  const systemPrompt = [
    "You are an expert hospitality and holiday-rental website translator.",
    `Translate accurately and naturally from ${sourceName} into ${targetName}, preserving tone, meaning, numbers, and proper nouns.`,
    formatInstructions,
    ...(contextInstruction ? [contextInstruction] : []),
    variantInstructions,
    'Respond with valid JSON ONLY matching this exact schema: { "candidates": [ { "text": "...", "style": "optional short label" } ] }. Omit "style" if no clear style distinction applies. Do not include any preamble, explanations, or markdown code fences.',
  ].join(" ");

  const trimmedHint = req.contextHint?.trim().slice(0, MAX_CONTEXT_HINT_LENGTH);
  const userPrompt = `Source language: ${sourceName} (${req.sourceLang})
Target language: ${targetName} (${req.targetLang})
Format: ${format}
Requested candidates: ${variantCount}${
    trimmedHint ? `\nReference context: ${trimmedHint}` : ""
  }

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

const SINGLELINE_PLAIN_CONTEXTS = new Set<TranslationFieldContext>([
  "section-name",
  "page-title",
  "link-text",
  "meta-title",
]);

/**
 * Post-processes translated candidates according to structured admin field rules:
 * - "slug": transliterates and sanitizes via cleanSlugInput, drops empty, deduplicates.
 * - Singleline plain contexts: strips accidental HTML, collapses newlines/whitespace, deduplicates.
 * - "meta-description": strips accidental HTML, normalizes whitespace/linebreaks, deduplicates.
 */
export function postProcessTranslationCandidates(
  candidates: TranslationCandidate[],
  fieldContext?: TranslationFieldContext
): TranslationCandidate[] {
  if (!fieldContext || fieldContext === "general") {
    return candidates;
  }

  const processed: TranslationCandidate[] = [];
  const seen = new Set<string>();

  for (const candidate of candidates) {
    const raw = candidate.text ?? "";
    let cleaned = "";

    if (fieldContext === "slug") {
      cleaned = cleanSlugInput(raw, false);
    } else if (SINGLELINE_PLAIN_CONTEXTS.has(fieldContext)) {
      cleaned = raw
        .replace(/<[^>]*>/g, "")
        .replace(/[\r\n\t]+/g, " ")
        .replace(/\s+/g, " ")
        .trim();
    } else if (fieldContext === "meta-description") {
      cleaned = raw
        .replace(/<[^>]*>/g, "")
        .replace(/\r\n?/g, "\n")
        .replace(/[ \t]+/g, " ")
        .replace(/\n{3,}/g, "\n\n")
        .trim();
    } else {
      cleaned = raw.trim();
    }

    if (!cleaned) {
      continue;
    }

    const dedupeKey =
      fieldContext === "slug" ? cleaned : cleaned.toLowerCase();
    if (seen.has(dedupeKey)) {
      continue;
    }
    seen.add(dedupeKey);
    processed.push({
      text: cleaned,
      ...(candidate.style ? { style: candidate.style } : {}),
    });
  }

  return processed;
}

export const MAX_BATCH_TRANSLATION_ITEMS = 40;
export const MAX_BATCH_TOTAL_CHARS = 25000;
export const MAX_CONTEXT_HINT_LENGTH = 500;

/**
 * Builds a single compact prompt pair to translate multiple structured plain-text
 * fields across one or more target languages in a single AI request.
 */
export function buildBatchTranslationPrompts(req: BatchTranslationRequest): {
  systemPrompt: string;
  userPrompt: string;
} {
  const sourceName = getTranslationLanguageName(req.sourceLang);

  const systemPrompt = [
    "You are an expert hospitality and holiday-rental website translator.",
    `Translate each item from ${sourceName} (${req.sourceLang}) into its specified targetLanguage.`,
    "Preserve tone, meaning, numbers, and proper nouns. Return plain text ONLY (no HTML tags, no markdown).",
    'Respect each item\'s fieldContext: "slug" -> short lowercase ASCII URL slug (a-z, 0-9, hyphens; transliterate non-ASCII like å/ä->a, ö/ø->o, ü->u, ß->ss; preserve any "/" subdirectory structure and translate every path segment into the target language, e.g. "boenden/sjostugan" -> "unterkuenfte/seehuette", with no leading/trailing slash; keep proper nouns and property/brand names verbatim without dropping suffixes unless the item\'s contextHint target-language page title uses a different name); "section-name" and "link-text" -> concise single-line menu label; "page-title" -> concise single-line headline; "meta-title" -> single-line SEO title ideally <= 60 characters; "meta-description" -> compelling plain-text SEO description ideally <= 160 characters.',
    'Respond with valid JSON ONLY matching this exact schema: { "translations": { "<id>": "<translated text>" } }. Include every requested item id. Do not include explanations or markdown code fences.',
  ].join(" ");

  const payload = {
    sourceLang: req.sourceLang,
    sourceLanguage: sourceName,
    items: req.items.map((item) => {
      const hint = item.contextHint?.trim().slice(0, MAX_CONTEXT_HINT_LENGTH);
      return {
        id: item.id,
        targetLang: item.targetLang,
        targetLanguage: getTranslationLanguageName(item.targetLang),
        fieldContext: item.fieldContext || "general",
        ...(hint ? { contextHint: hint } : {}),
        text: item.text,
      };
    }),
  };

  return {
    systemPrompt,
    userPrompt: JSON.stringify(payload),
  };
}

/**
 * Parses batch translation JSON output and post-processes every field according
 * to its fieldContext (sanitizing slugs with cleanSlugInput and stripping accidental HTML).
 */
export function parseBatchTranslations(
  rawText: string,
  items: BatchTranslationItem[]
): Record<string, string> {
  const stripped = stripMarkdownCodeFences(rawText || "");
  if (!stripped) {
    return {};
  }

  let map: Record<string, unknown> | null = null;
  try {
    const parsed: unknown = JSON.parse(stripped);
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
      const record = parsed as Record<string, unknown>;
      if (
        record.translations &&
        typeof record.translations === "object" &&
        !Array.isArray(record.translations)
      ) {
        map = record.translations as Record<string, unknown>;
      } else {
        map = record;
      }
    }
  } catch {
    return {};
  }

  if (!map) {
    return {};
  }

  const results: Record<string, string> = {};
  for (const item of items) {
    const rawVal = map[item.id];
    if (typeof rawVal !== "string") {
      continue;
    }
    const processed = postProcessTranslationCandidates(
      [{ text: rawVal }],
      item.fieldContext || "general"
    );
    const cleaned = processed[0]?.text;
    if (cleaned) {
      results[item.id] = cleaned;
    }
  }

  return results;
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
