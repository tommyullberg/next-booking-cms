import { prisma } from "@cms/db";
import {
  AiApiKeySource,
  AiTranslationAdminSettings,
  AiTranslationProvider,
  AiTranslationPublicSettings,
  AiTranslationSettingsUpdate,
  DEFAULT_AI_TRANSLATION_SETTINGS,
} from "@cms/types/settings";
import { decryptSecret, encryptSecret, maskApiKey } from "./crypto";
import { DEFAULT_MODEL_BY_PROVIDER } from "./models";
import { resolveTimeoutMs } from "./prompt-utils";
import { ResolvedAiTranslationConfig } from "./types";

export const AI_TRANSLATION_SETTING_KEY = "ai_translation_settings";

export const ENV_KEY_BY_PROVIDER: Record<AiTranslationProvider, string> = {
  gemini: "GEMINI_API_KEY",
  openai: "OPENAI_API_KEY",
  anthropic: "ANTHROPIC_API_KEY",
  deepl: "DEEPL_API_KEY",
};

const VALID_PROVIDERS: readonly AiTranslationProvider[] = [
  "gemini",
  "openai",
  "anthropic",
  "deepl",
];

const MAX_MODEL_LENGTH = 120;
const MAX_API_KEY_LENGTH = 500;

interface StoredAiTranslationSettings {
  enabled: boolean;
  provider: AiTranslationProvider;
  model: string;
  variantCount: 1 | 3;
  requestTimeoutMs: number;
  encryptedApiKey?: string | null;
}

export function isValidAiProvider(val: unknown): val is AiTranslationProvider {
  return (
    typeof val === "string" &&
    (VALID_PROVIDERS as readonly string[]).includes(val)
  );
}

function normalizeStoredSettings(raw: unknown): StoredAiTranslationSettings {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    return {
      enabled: DEFAULT_AI_TRANSLATION_SETTINGS.enabled,
      provider: DEFAULT_AI_TRANSLATION_SETTINGS.provider,
      model: DEFAULT_AI_TRANSLATION_SETTINGS.model,
      variantCount: DEFAULT_AI_TRANSLATION_SETTINGS.variantCount,
      requestTimeoutMs: resolveTimeoutMs(undefined),
      encryptedApiKey: null,
    };
  }

  const record = raw as Record<string, unknown>;
  const provider: AiTranslationProvider = isValidAiProvider(record.provider)
    ? record.provider
    : DEFAULT_AI_TRANSLATION_SETTINGS.provider;
  const rawModel =
    typeof record.model === "string" ? record.model.trim() : "";
  const model =
    rawModel && rawModel.length <= MAX_MODEL_LENGTH
      ? rawModel
      : DEFAULT_MODEL_BY_PROVIDER[provider];
  const variantCount: 1 | 3 = record.variantCount === 1 ? 1 : 3;
  const requestTimeoutMs = resolveTimeoutMs(
    typeof record.requestTimeoutMs === "number"
      ? record.requestTimeoutMs
      : undefined
  );
  const enabled = typeof record.enabled === "boolean" ? record.enabled : false;
  const encryptedApiKey =
    typeof record.encryptedApiKey === "string" && record.encryptedApiKey.trim()
      ? record.encryptedApiKey.trim()
      : null;

  return {
    enabled,
    provider,
    model,
    variantCount,
    requestTimeoutMs,
    encryptedApiKey,
  };
}

async function readStoredAiSettings(): Promise<StoredAiTranslationSettings> {
  const row = await prisma.setting.findUnique({
    where: { setting_key: AI_TRANSLATION_SETTING_KEY },
  });
  if (!row?.setting_value) {
    return normalizeStoredSettings(null);
  }
  try {
    return normalizeStoredSettings(JSON.parse(row.setting_value));
  } catch {
    return normalizeStoredSettings(null);
  }
}

function resolveApiKeyForProvider(
  stored: StoredAiTranslationSettings,
  targetProvider: AiTranslationProvider,
  explicitApiKey?: string
): { apiKey?: string; keySource: AiApiKeySource } {
  const trimmedExplicit = explicitApiKey?.trim();
  if (trimmedExplicit) {
    return { apiKey: trimmedExplicit, keySource: "admin" };
  }

  // Only reuse the stored encrypted key when targeting the same provider it was saved for.
  if (stored.encryptedApiKey && targetProvider === stored.provider) {
    try {
      const decrypted = decryptSecret(stored.encryptedApiKey).trim();
      if (decrypted) {
        return { apiKey: decrypted, keySource: "admin" };
      }
    } catch {
      // Fail safely when the encryption key has rotated or the payload is tampered.
      return { apiKey: undefined, keySource: "none" };
    }
  }

  const envVarName = ENV_KEY_BY_PROVIDER[targetProvider];
  const envValue = process.env[envVarName]?.trim();
  if (envValue) {
    return { apiKey: envValue, keySource: "env" };
  }

  return { apiKey: undefined, keySource: "none" };
}

/**
 * Resolves the effective runtime AI translation configuration, optionally overlaid with unsaved values.
 */
export async function resolveAiTranslationRuntimeConfig(overrides?: {
  provider?: AiTranslationProvider;
  model?: string;
  apiKey?: string;
  variantCount?: 1 | 3;
  requestTimeoutMs?: number;
}): Promise<ResolvedAiTranslationConfig> {
  const stored = await readStoredAiSettings();
  const provider =
    overrides?.provider && isValidAiProvider(overrides.provider)
      ? overrides.provider
      : stored.provider;

  const trimmedOverrideModel = overrides?.model?.trim();
  const model = trimmedOverrideModel
    ? trimmedOverrideModel
    : provider === stored.provider
    ? stored.model
    : DEFAULT_MODEL_BY_PROVIDER[provider];

  const variantCount: 1 | 3 =
    overrides?.variantCount === 1
      ? 1
      : overrides?.variantCount === 3
      ? 3
      : stored.variantCount;

  const requestTimeoutMs =
    overrides?.requestTimeoutMs !== undefined
      ? resolveTimeoutMs(overrides.requestTimeoutMs)
      : stored.requestTimeoutMs;

  const { apiKey, keySource } = resolveApiKeyForProvider(
    stored,
    provider,
    overrides?.apiKey
  );

  return {
    enabled: stored.enabled,
    provider,
    model,
    variantCount,
    requestTimeoutMs,
    apiKey,
    keySource,
  };
}

/**
 * Returns non-sensitive AI translation settings safe for general CMS clients and editors.
 */
export async function getAiTranslationPublicSettings(): Promise<AiTranslationPublicSettings> {
  const runtime = await resolveAiTranslationRuntimeConfig();
  return {
    enabled: runtime.enabled,
    provider: runtime.provider,
    model: runtime.model,
    variantCount: runtime.variantCount,
    configured: Boolean(runtime.apiKey),
  };
}

/**
 * Returns AI translation settings with masked key metadata for ADMIN/SUPERADMIN screens.
 */
export async function getAiTranslationAdminSettings(): Promise<AiTranslationAdminSettings> {
  const runtime = await resolveAiTranslationRuntimeConfig();
  const hasApiKey = Boolean(runtime.apiKey);
  return {
    enabled: runtime.enabled,
    provider: runtime.provider,
    model: runtime.model,
    variantCount: runtime.variantCount,
    requestTimeoutMs: runtime.requestTimeoutMs ?? resolveTimeoutMs(undefined),
    configured: hasApiKey,
    hasApiKey,
    maskedApiKey: runtime.apiKey ? maskApiKey(runtime.apiKey) : null,
    keySource: runtime.keySource,
  };
}

/**
 * Validates and persists AI translation settings, encrypting any newly supplied API key.
 */
export async function saveAiTranslationSettings(
  update: AiTranslationSettingsUpdate
): Promise<AiTranslationAdminSettings> {
  if (!update || typeof update !== "object" || Array.isArray(update)) {
    throw new Error("Invalid AI translation settings payload.");
  }

  const existing = await readStoredAiSettings();

  let provider = existing.provider;
  if (update.provider !== undefined) {
    if (!isValidAiProvider(update.provider)) {
      throw new Error("Unsupported AI translation provider.");
    }
    provider = update.provider;
  }

  const providerChanged = provider !== existing.provider;

  let model = providerChanged
    ? DEFAULT_MODEL_BY_PROVIDER[provider]
    : existing.model;
  if (update.model !== undefined) {
    if (typeof update.model !== "string") {
      throw new Error("Model must be a string.");
    }
    const trimmedModel = update.model.trim();
    if (trimmedModel.length > MAX_MODEL_LENGTH) {
      throw new Error(
        `Model name must not exceed ${MAX_MODEL_LENGTH} characters.`
      );
    }
    model = trimmedModel || DEFAULT_MODEL_BY_PROVIDER[provider];
  }

  let variantCount = existing.variantCount;
  if (update.variantCount !== undefined) {
    if (update.variantCount !== 1 && update.variantCount !== 3) {
      throw new Error("variantCount must be either 1 or 3.");
    }
    variantCount = update.variantCount;
  }

  let requestTimeoutMs = existing.requestTimeoutMs;
  if (update.requestTimeoutMs !== undefined) {
    if (
      typeof update.requestTimeoutMs !== "number" ||
      !Number.isFinite(update.requestTimeoutMs)
    ) {
      throw new Error("requestTimeoutMs must be a valid number.");
    }
    requestTimeoutMs = resolveTimeoutMs(update.requestTimeoutMs);
  }

  const enabled =
    typeof update.enabled === "boolean" ? update.enabled : existing.enabled;

  let encryptedApiKey: string | null = existing.encryptedApiKey ?? null;

  if (update.clearApiKey === true) {
    encryptedApiKey = null;
  } else if (update.apiKey !== undefined) {
    if (typeof update.apiKey !== "string") {
      throw new Error("API key must be a string.");
    }
    const trimmedKey = update.apiKey.trim();
    if (trimmedKey.length > MAX_API_KEY_LENGTH) {
      throw new Error(
        `API key must not exceed ${MAX_API_KEY_LENGTH} characters.`
      );
    }
    if (trimmedKey.length > 0) {
      encryptedApiKey = encryptSecret(trimmedKey);
    } else if (providerChanged) {
      // Never retain an encrypted key belonging to the previous provider.
      encryptedApiKey = null;
    }
  } else if (providerChanged) {
    // Clear previous provider key when switching providers without supplying a new one.
    encryptedApiKey = null;
  }

  const nextStored: StoredAiTranslationSettings = {
    enabled,
    provider,
    model,
    variantCount,
    requestTimeoutMs,
    encryptedApiKey,
  };

  await prisma.setting.upsert({
    where: { setting_key: AI_TRANSLATION_SETTING_KEY },
    update: { setting_value: JSON.stringify(nextStored) },
    create: {
      setting_key: AI_TRANSLATION_SETTING_KEY,
      setting_value: JSON.stringify(nextStored),
    },
  });

  return getAiTranslationAdminSettings();
}
