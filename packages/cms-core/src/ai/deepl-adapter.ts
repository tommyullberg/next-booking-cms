import { sanitizeRichTextHtml } from "@cms/components/rich-text/sanitizer";
import {
  isTimeoutError,
  postProcessTranslationCandidates,
  redactSecret,
  resolveTimeoutMs,
} from "./prompt-utils";
import {
  BatchTranslationItem,
  BatchTranslationRequest,
  BatchTranslationResponse,
  TranslationAdapter,
  TranslationFormat,
  TranslationRequest,
  TranslationResponse,
} from "./types";

export const DEFAULT_DEEPL_MODEL = "quality_optimized";

const DEEPL_SOURCE_LANG_MAP: Record<string, string> = {
  sv: "SV",
  en: "EN",
  de: "DE",
  fi: "FI",
  no: "NB",
  da: "DA",
};

const DEEPL_TARGET_LANG_MAP: Record<string, string> = {
  sv: "SV",
  en: "EN-GB",
  de: "DE",
  fi: "FI",
  no: "NB",
  da: "DA",
};

interface DeepLTranslateResponse {
  translations?: Array<{
    text?: string;
  }>;
}

export class DeepLTranslationAdapter implements TranslationAdapter {
  readonly provider = "deepl" as const;

  async translate(
    req: TranslationRequest,
    options: {
      apiKey: string;
      model?: string;
      timeoutMs?: number;
      fetchFn?: typeof fetch;
    }
  ): Promise<TranslationResponse> {
    const apiKey = options.apiKey?.trim();
    const model = options.model?.trim() || DEFAULT_DEEPL_MODEL;
    const timeoutMs = resolveTimeoutMs(options.timeoutMs);
    const fetchFn = options.fetchFn ?? fetch;

    if (!apiKey) {
      return {
        translatedText: req.text,
        candidates: [],
        provider: this.provider,
        model,
        success: false,
        error: "DeepL API key is not configured.",
      };
    }

    const format: TranslationFormat =
      req.format === "richtext" ? "richtext" : "plain";
    const sourceLang =
      DEEPL_SOURCE_LANG_MAP[req.sourceLang.trim().toLowerCase()] ||
      req.sourceLang.trim().toUpperCase();
    const targetLang =
      DEEPL_TARGET_LANG_MAP[req.targetLang.trim().toLowerCase()] ||
      req.targetLang.trim().toUpperCase();

    // DeepL Free keys end with ":fx"; all others use the Pro endpoint.
    const endpoint = apiKey.endsWith(":fx")
      ? "https://api-free.deepl.com/v2/translate"
      : "https://api.deepl.com/v2/translate";

    const payload: Record<string, unknown> = {
      text: [req.text],
      source_lang: sourceLang,
      target_lang: targetLang,
    };

    if (format === "richtext") {
      payload.tag_handling = "html";
    }

    if (model === "quality_optimized" || model === "latency_optimized") {
      payload.model_type = model;
    }

    try {
      const response = await fetchFn(endpoint, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `DeepL-Auth-Key ${apiKey}`,
        },
        body: JSON.stringify(payload),
        signal: AbortSignal.timeout(timeoutMs),
      });

      if (!response.ok) {
        const errorText = await response.text().catch(() => "");
        const details = errorText ? `: ${errorText.slice(0, 300)}` : "";
        return {
          translatedText: req.text,
          candidates: [],
          provider: this.provider,
          model,
          success: false,
          error: redactSecret(
            `DeepL API error (${response.status})${details}`,
            apiKey
          ),
        };
      }

      const data = (await response.json()) as DeepLTranslateResponse;
      const rawText = (data.translations?.[0]?.text ?? "").trim();
      const translatedText =
        format === "richtext"
          ? sanitizeRichTextHtml(rawText).trim()
          : rawText;

      if (!translatedText) {
        return {
          translatedText: req.text,
          candidates: [],
          provider: this.provider,
          model,
          success: false,
          error: "Empty translation response received from DeepL.",
        };
      }

      // DeepL natively returns a single translation regardless of variantCount.
      return {
        translatedText,
        candidates: [{ text: translatedText, style: "deepl" }],
        provider: this.provider,
        model,
        success: true,
      };
    } catch (err: unknown) {
      const message =
        err instanceof Error ? err.message : "Unknown error calling DeepL API";
      return {
        translatedText: req.text,
        candidates: [],
        provider: this.provider,
        model,
        success: false,
        timedOut: isTimeoutError(err),
        error: redactSecret(message, apiKey),
      };
    }
  }

  async translateBatch(
    req: BatchTranslationRequest,
    options: {
      apiKey: string;
      model?: string;
      timeoutMs?: number;
      fetchFn?: typeof fetch;
    }
  ): Promise<BatchTranslationResponse> {
    const apiKey = options.apiKey?.trim();
    const model = options.model?.trim() || DEFAULT_DEEPL_MODEL;
    const timeoutMs = resolveTimeoutMs(options.timeoutMs);
    const fetchFn = options.fetchFn ?? fetch;

    if (!apiKey) {
      return {
        translations: {},
        provider: this.provider,
        model,
        success: false,
        error: "DeepL API key is not configured.",
      };
    }

    const endpoint = apiKey.endsWith(":fx")
      ? "https://api-free.deepl.com/v2/translate"
      : "https://api.deepl.com/v2/translate";
    const sourceLang =
      DEEPL_SOURCE_LANG_MAP[req.sourceLang.trim().toLowerCase()] ||
      req.sourceLang.trim().toUpperCase();

    const grouped = new Map<string, BatchTranslationItem[]>();
    for (const item of req.items) {
      const key = item.targetLang.trim().toLowerCase();
      const bucket = grouped.get(key) || [];
      bucket.push(item);
      grouped.set(key, bucket);
    }

    const translations: Record<string, string> = {};

    try {
      for (const [normTarget, items] of grouped.entries()) {
        const targetLang =
          DEEPL_TARGET_LANG_MAP[normTarget] || normTarget.toUpperCase();
        const payload: Record<string, unknown> = {
          text: items.map((i) => i.text),
          source_lang: sourceLang,
          target_lang: targetLang,
        };
        if (model === "quality_optimized" || model === "latency_optimized") {
          payload.model_type = model;
        }

        const response = await fetchFn(endpoint, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `DeepL-Auth-Key ${apiKey}`,
          },
          body: JSON.stringify(payload),
          signal: AbortSignal.timeout(timeoutMs),
        });

        if (!response.ok) {
          const errorText = await response.text().catch(() => "");
          const details = errorText ? `: ${errorText.slice(0, 300)}` : "";
          return {
            translations,
            provider: this.provider,
            model,
            success: false,
            error: redactSecret(
              `DeepL API error (${response.status})${details}`,
              apiKey
            ),
          };
        }

        const data = (await response.json()) as DeepLTranslateResponse;
        const rows = data.translations || [];
        items.forEach((item, idx) => {
          const raw = (rows[idx]?.text ?? "").trim();
          if (!raw) return;
          const processed = postProcessTranslationCandidates(
            [{ text: raw }],
            item.fieldContext || "general"
          );
          if (processed[0]?.text) {
            translations[item.id] = processed[0].text;
          }
        });
      }

      if (Object.keys(translations).length === 0) {
        return {
          translations: {},
          provider: this.provider,
          model,
          success: false,
          error: "Empty batch translation response received from DeepL.",
        };
      }

      return {
        translations,
        provider: this.provider,
        model,
        success: true,
      };
    } catch (err: unknown) {
      const message =
        err instanceof Error ? err.message : "Unknown error calling DeepL API";
      return {
        translations,
        provider: this.provider,
        model,
        success: false,
        timedOut: isTimeoutError(err),
        error: redactSecret(message, apiKey),
      };
    }
  }
}
