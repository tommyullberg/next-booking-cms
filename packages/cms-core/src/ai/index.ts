import { AnthropicTranslationAdapter } from "./anthropic-adapter";
import { resolveAiTranslationRuntimeConfig } from "./config";
import { DeepLTranslationAdapter } from "./deepl-adapter";
import { GeminiTranslationAdapter } from "./gemini-adapter";
import { DEFAULT_MODEL_BY_PROVIDER } from "./models";
import { OpenAiTranslationAdapter } from "./openai-adapter";
import {
  normalizeVariantCount,
  postProcessTranslationCandidates,
  resolveTimeoutMs,
} from "./prompt-utils";
import {
  AiTranslationProvider,
  BatchTranslationItem,
  BatchTranslationRequest,
  BatchTranslationResponse,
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
    const processed =
      req.fieldContext && req.fieldContext !== "general"
        ? postProcessTranslationCandidates(
            [{ text: req.text }],
            req.fieldContext
          )
        : [{ text: req.text }];
    return {
      translatedText: processed[0]?.text ?? "",
      candidates: processed,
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

  const response = await adapter.translate(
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

  if (response.success && req.fieldContext && req.fieldContext !== "general") {
    const processed = postProcessTranslationCandidates(
      response.candidates,
      req.fieldContext
    );
    return {
      ...response,
      candidates: processed,
      translatedText: processed[0]?.text ?? "",
    };
  }

  return response;
}

/**
 * Translates multiple structured plain-text items in a single AI request
 * (or per-language array request for DeepL) to minimize token and quota usage.
 */
export async function translateBatch(
  req: BatchTranslationRequest,
  runtimeConfig?: Partial<ResolvedAiTranslationConfig> & {
    timeoutMs?: number;
    fetchFn?: typeof fetch;
  }
): Promise<BatchTranslationResponse> {
  const sourceNorm = req.sourceLang.trim().toLowerCase();
  const sameLangResults: Record<string, string> = {};
  const crossLangItems: BatchTranslationItem[] = [];

  for (const item of req.items) {
    if (item.targetLang.trim().toLowerCase() === sourceNorm) {
      const processed =
        item.fieldContext && item.fieldContext !== "general"
          ? postProcessTranslationCandidates(
              [{ text: item.text }],
              item.fieldContext
            )
          : [{ text: item.text.trim() }];
      if (processed[0]?.text) {
        sameLangResults[item.id] = processed[0].text;
      }
    } else {
      crossLangItems.push(item);
    }
  }

  if (crossLangItems.length === 0) {
    return {
      translations: sameLangResults,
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
      variantCount: 1,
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
      variantCount: 1,
    });
    effectiveConfig = {
      ...resolved,
      enabled: runtimeConfig?.enabled ?? resolved.enabled,
    };
  }

  if (!effectiveConfig.enabled) {
    return {
      translations: {},
      provider: effectiveConfig.provider,
      model: effectiveConfig.model,
      success: false,
      error: "AI translation is disabled in CMS Settings.",
    };
  }

  if (!effectiveConfig.apiKey) {
    return {
      translations: {},
      provider: effectiveConfig.provider,
      model: effectiveConfig.model,
      success: false,
      error:
        "No API key configured for the selected AI translation provider.",
    };
  }

  const adapter = getAdapterForProvider(effectiveConfig.provider);
  if (!adapter.translateBatch) {
    return {
      translations: {},
      provider: effectiveConfig.provider,
      model: effectiveConfig.model,
      success: false,
      error: `Batch translation is not supported by provider "${effectiveConfig.provider}".`,
    };
  }

  const batchResult = await adapter.translateBatch(
    {
      sourceLang: req.sourceLang,
      items: crossLangItems,
    },
    {
      apiKey: effectiveConfig.apiKey,
      model: effectiveConfig.model,
      timeoutMs: runtimeConfig?.timeoutMs ?? effectiveConfig.requestTimeoutMs,
      fetchFn: runtimeConfig?.fetchFn,
    }
  );

  if (!batchResult.success) {
    return batchResult;
  }

  return {
    ...batchResult,
    translations: {
      ...sameLangResults,
      ...batchResult.translations,
    },
  };
}
