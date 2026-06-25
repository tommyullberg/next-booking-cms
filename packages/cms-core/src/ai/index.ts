import { AnthropicTranslationAdapter } from "./anthropic-adapter";
import { resolveAiTranslationRuntimeConfig } from "./config";
import { DeepLTranslationAdapter } from "./deepl-adapter";
import { GeminiTranslationAdapter } from "./gemini-adapter";
import { DEFAULT_MODEL_BY_PROVIDER } from "./models";
import { OpenAiTranslationAdapter } from "./openai-adapter";
import { normalizeVariantCount, resolveTimeoutMs } from "./prompt-utils";
import {
  AiTranslationProvider,
  ResolvedAiTranslationConfig,
  TranslationAdapter,
  TranslationRequest,
  TranslationResponse,
} from "./types";

export * from "./types";
export * from "./crypto";
export * from "./prompt-utils";
export * from "./link-localizer";
export * from "./models";
export * from "./config";
export * from "./logs";
export * from "./gemini-adapter";
export * from "./openai-adapter";
export * from "./anthropic-adapter";
export * from "./deepl-adapter";

function getAdapterForProvider(
  provider: AiTranslationProvider
): TranslationAdapter {
  switch (provider) {
    case "gemini":
      return new GeminiTranslationAdapter();
    case "openai":
      return new OpenAiTranslationAdapter();
    case "anthropic":
      return new AnthropicTranslationAdapter();
    case "deepl":
      return new DeepLTranslationAdapter();
  }
}

/**
 * Translates text using the single configured AI translation provider (no cross-provider fallback).
 */
export async function translateText(
  req: TranslationRequest,
  runtimeConfig?: Partial<ResolvedAiTranslationConfig> & {
    timeoutMs?: number;
    fetchFn?: typeof fetch;
  }
): Promise<TranslationResponse> {
  if (req.sourceLang === req.targetLang) {
    return {
      translatedText: req.text,
      candidates: [{ text: req.text }],
      provider: runtimeConfig?.provider || "gemini",
      model: runtimeConfig?.model,
      success: true,
    };
  }

  let effectiveConfig: ResolvedAiTranslationConfig;
  if (runtimeConfig?.apiKey?.trim()) {
    const provider = runtimeConfig.provider || "gemini";
    effectiveConfig = {
      enabled: runtimeConfig.enabled ?? true,
      provider,
      model: runtimeConfig.model?.trim() || DEFAULT_MODEL_BY_PROVIDER[provider],
      variantCount: normalizeVariantCount(
        req.variantCount ?? runtimeConfig.variantCount
      ),
      requestTimeoutMs: resolveTimeoutMs(
        runtimeConfig.timeoutMs ?? runtimeConfig.requestTimeoutMs
      ),
      apiKey: runtimeConfig.apiKey.trim(),
      keySource: runtimeConfig.keySource || "admin",
    };
  } else {
    const resolved = await resolveAiTranslationRuntimeConfig({
      provider: runtimeConfig?.provider,
      model: runtimeConfig?.model,
      variantCount: runtimeConfig?.variantCount,
    });
    effectiveConfig = {
      ...resolved,
      enabled: runtimeConfig?.enabled ?? resolved.enabled,
    };
  }

  if (!effectiveConfig.enabled) {
    return {
      translatedText: req.text,
      candidates: [],
      provider: effectiveConfig.provider,
      model: effectiveConfig.model,
      success: false,
      error: "AI translation is disabled in CMS Settings.",
    };
  }

  if (!effectiveConfig.apiKey) {
    return {
      translatedText: req.text,
      candidates: [],
      provider: effectiveConfig.provider,
      model: effectiveConfig.model,
      success: false,
      error:
        "No API key configured for the selected AI translation provider.",
    };
  }

  const adapter = getAdapterForProvider(effectiveConfig.provider);
  const variantCount = normalizeVariantCount(
    req.variantCount ?? effectiveConfig.variantCount
  );

  return adapter.translate(
    {
      ...req,
      variantCount,
    },
    {
      apiKey: effectiveConfig.apiKey,
      model: effectiveConfig.model,
      timeoutMs: runtimeConfig?.timeoutMs ?? effectiveConfig.requestTimeoutMs,
      fetchFn: runtimeConfig?.fetchFn,
    }
  );
}
