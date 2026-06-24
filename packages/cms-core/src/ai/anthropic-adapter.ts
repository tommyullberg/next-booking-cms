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

// No hardcoded numbered version default; model is selected dynamically from the provider API.
const ANTHROPIC_API_VERSION = "2023-06-01";

interface AnthropicMessagesResponse {
  content?: Array<{
    type?: string;
    text?: string;
  }>;
}

export class AnthropicTranslationAdapter implements TranslationAdapter {
  readonly provider = "anthropic" as const;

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
        error: "Anthropic API key is not configured.",
      };
    }

    if (!model) {
      return {
        translatedText: req.text,
        candidates: [],
        provider: this.provider,
        model,
        success: false,
        error:
          "No Anthropic model selected. Refresh and select a model in CMS Settings.",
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
      const response = await fetchFn("https://api.anthropic.com/v1/messages", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-api-key": apiKey,
          "anthropic-version": ANTHROPIC_API_VERSION,
        },
        body: JSON.stringify({
          model,
          system: systemPrompt,
          max_tokens: 4096,
          temperature: 0.3,
          messages: [{ role: "user", content: userPrompt }],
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
            `Anthropic API error (${response.status})${details}`,
            apiKey
          ),
        };
      }

      const data = (await response.json()) as AnthropicMessagesResponse;
      const rawText = (data.content ?? [])
        .filter((block) => block.type === "text" && typeof block.text === "string")
        .map((block) => block.text ?? "")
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
          error: "Empty translation response received from Anthropic.",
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
        err instanceof Error
          ? err.message
          : "Unknown error calling Anthropic API";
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
