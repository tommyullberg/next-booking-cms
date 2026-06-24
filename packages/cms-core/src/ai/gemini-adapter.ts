import {
  buildTranslationPrompts,
  isTimeoutError,
  normalizeVariantCount,
  parseTranslationCandidates,
  redactSecret,
  resolveTimeoutMs,
} from "./prompt-utils";
import {
  TranslationAdapter,
  TranslationFormat,
  TranslationRequest,
  TranslationResponse,
} from "./types";

export const DEFAULT_GEMINI_MODEL = "gemini-flash-lite-latest";

interface GeminiGenerateContentResponse {
  candidates?: Array<{
    content?: {
      parts?: Array<{
        text?: string;
      }>;
    };
  }>;
}

export class GeminiTranslationAdapter implements TranslationAdapter {
  readonly provider = "gemini" as const;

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
    const model = options.model?.trim() || DEFAULT_GEMINI_MODEL;
    const timeoutMs = resolveTimeoutMs(options.timeoutMs);
    const fetchFn = options.fetchFn ?? fetch;

    if (!apiKey) {
      return {
        translatedText: req.text,
        candidates: [],
        provider: this.provider,
        model,
        success: false,
        error: "Gemini API key is not configured.",
      };
    }

    const format: TranslationFormat =
      req.format === "richtext" ? "richtext" : "plain";
    const variantCount = normalizeVariantCount(req.variantCount);
    const { systemPrompt, userPrompt } = buildTranslationPrompts({
      ...req,
      format,
      variantCount,
    });

    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
      model
    )}:generateContent`;

    try {
      const response = await fetchFn(url, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-goog-api-key": apiKey,
        },
        body: JSON.stringify({
          systemInstruction: {
            parts: [{ text: systemPrompt }],
          },
          contents: [
            {
              role: "user",
              parts: [{ text: userPrompt }],
            },
          ],
          generationConfig: {
            temperature: 0.3,
            responseMimeType: "application/json",
          },
        }),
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
            `Gemini API error (${response.status})${details}`,
            apiKey
          ),
        };
      }

      const data = (await response.json()) as GeminiGenerateContentResponse;
      const rawText = (data.candidates?.[0]?.content?.parts ?? [])
        .map((part) => part.text ?? "")
        .join("")
        .trim();

      const candidates = parseTranslationCandidates(
        rawText,
        format,
        variantCount
      );

      if (candidates.length === 0) {
        return {
          translatedText: req.text,
          candidates: [],
          provider: this.provider,
          model,
          success: false,
          error: "Empty translation response received from Gemini.",
        };
      }

      return {
        translatedText: candidates[0].text,
        candidates,
        provider: this.provider,
        model,
        success: true,
      };
    } catch (err: unknown) {
      const message =
        err instanceof Error ? err.message : "Unknown error calling Gemini API";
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
}
