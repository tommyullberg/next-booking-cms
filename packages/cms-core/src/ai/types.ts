import {
  AiApiKeySource,
  AiModelOption,
  AiTranslationLogEntry,
  AiTranslationLogType,
  AiTranslationProvider,
  AiTranslationStatusSummary,
} from "@cms/types/settings";

export type {
  AiApiKeySource,
  AiModelOption,
  AiTranslationLogEntry,
  AiTranslationLogType,
  AiTranslationProvider,
  AiTranslationStatusSummary,
};

export type TranslationFormat = "plain" | "richtext";

export interface TranslationCandidate {
  text: string;
  style?: string;
}

export interface TranslationRequest {
  text: string;
  sourceLang: string;
  targetLang: string;
  format?: TranslationFormat;
  variantCount?: 1 | 3;
}

export interface TranslationResponse {
  translatedText: string;
  candidates: TranslationCandidate[];
  provider: AiTranslationProvider;
  model?: string;
  success: boolean;
  timedOut?: boolean;
  error?: string;
}

export interface ResolvedAiTranslationConfig {
  enabled: boolean;
  provider: AiTranslationProvider;
  model: string;
  variantCount: 1 | 3;
  requestTimeoutMs?: number;
  apiKey?: string;
  keySource: AiApiKeySource;
}

export interface TranslationAdapter {
  readonly provider: AiTranslationProvider;
  translate(
    req: TranslationRequest,
    options: {
      apiKey: string;
      model?: string;
      timeoutMs?: number;
      fetchFn?: typeof fetch;
    }
  ): Promise<TranslationResponse>;
}
