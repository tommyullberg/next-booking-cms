import {
  buildBatchTranslationPrompts,
  buildTranslationPrompts,
  isTimeoutError,
  normalizeVariantCount,
  parseBatchTranslations,
  parseTranslationCandidates,
  redactSecret,
  resolveTimeoutMs,
} from "./prompt-utils";
import {
  BatchTranslationRequest,
  BatchTranslationResponse,
  TranslationAdapter,
  TranslationFormat,
  TranslationRequest,
  TranslationResponse,
} from "./types";

// No hardcoded numbered version default; model is selected dynamically from the provider API.

interface OpenAiChatCompletionsResponse {
  choices?: Array<{
    message?: {
      content?: string | null;
    };
  }>;
}

export class OpenAiTranslationAdapter implements TranslationAdapter {
  readonly provider = "openai" as const;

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
    const model = options.model?.trim() || "";
    const timeoutMs = resolveTimeoutMs(options.timeoutMs);
    const fetchFn = options.fetchFn ?? fetch;

    if (!apiKey) {
      return {
        translatedText: req.text,
        candidates: [],
        provider: this.provider,
        model,
        success: false,
        error: "OpenAI API key is not configured.",
      };
    }

    if (!model) {
      return {
        translatedText: req.text,
        candidates: [],
        provider: this.provider,
        success: false,
        error:
          "No OpenAI model selected. Refresh and select a model in CMS Settings.",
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

    try {
      const response = await fetchFn("https://api.openai.com/v1/chat/completions", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${apiKey}`,
        },
        body: JSON.stringify({
          model,
          messages: [
            { role: "system", content: systemPrompt },
            { role: "user", content: userPrompt },
          ],
          response_format: { type: "json_object" },
          temperature: 0.3,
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
            `OpenAI API error (${response.status})${details}`,
            apiKey
          ),
        };
      }

      const data = (await response.json()) as OpenAiChatCompletionsResponse;
      const rawText = (data.choices?.[0]?.message?.content ?? "").trim();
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
          error: "Empty translation response received from OpenAI.",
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
        err instanceof Error ? err.message : "Unknown error calling OpenAI API";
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
    const model = options.model?.trim() || "";
    const timeoutMs = resolveTimeoutMs(options.timeoutMs);
    const fetchFn = options.fetchFn ?? fetch;

    if (!apiKey) {
      return {
        translations: {},
        provider: this.provider,
        model,
        success: false,
        error: "OpenAI API key is not configured.",
      };
    }

    if (!model) {
      return {
        translations: {},
        provider: this.provider,
        success: false,
        error:
          "No OpenAI model selected. Refresh and select a model in CMS Settings.",
      };
    }

    const { systemPrompt, userPrompt } = buildBatchTranslationPrompts(req);

    try {
      const response = await fetchFn("https://api.openai.com/v1/chat/completions", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${apiKey}`,
        },
        body: JSON.stringify({
          model,
          messages: [
            { role: "system", content: systemPrompt },
            { role: "user", content: userPrompt },
          ],
          response_format: { type: "json_object" },
          temperature: 0.2,
        }),
        signal: AbortSignal.timeout(timeoutMs),
      });

      if (!response.ok) {
        const errorText = await response.text().catch(() => "");
        const details = errorText ? `: ${errorText.slice(0, 300)}` : "";
        return {
          translations: {},
          provider: this.provider,
          model,
          success: false,
          error: redactSecret(
            `OpenAI API error (${response.status})${details}`,
            apiKey
          ),
        };
      }

      const data = (await response.json()) as OpenAiChatCompletionsResponse;
      const rawText = (data.choices?.[0]?.message?.content ?? "").trim();
      const translations = parseBatchTranslations(rawText, req.items);
      if (Object.keys(translations).length === 0) {
        return {
          translations: {},
          provider: this.provider,
          model,
          success: false,
          error: "Empty batch translation response received from OpenAI.",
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
        err instanceof Error ? err.message : "Unknown error calling OpenAI API";
      return {
        translations: {},
        provider: this.provider,
        model,
        success: false,
        timedOut: isTimeoutError(err),
        error: redactSecret(message, apiKey),
      };
    }
  }
}
