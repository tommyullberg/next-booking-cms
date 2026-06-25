import { prisma } from "@cms/db";
import { AiModelOption, AiTranslationProvider } from "@cms/types/settings";
import { redactSecret } from "./prompt-utils";

export const AI_MODEL_CACHE_TTL_MS = 24 * 60 * 60 * 1000;
export const AI_MODELS_CACHE_SETTING_KEY = "ai_translation_models_cache";

export const DEFAULT_MODEL_BY_PROVIDER: Record<AiTranslationProvider, string> = {
  gemini: "gemini-flash-lite-latest",
  openai: "",
  anthropic: "",
  deepl: "quality_optimized",
};

export const FALLBACK_MODELS_BY_PROVIDER: Record<
  AiTranslationProvider,
  AiModelOption[]
> = {
  // Evergreen rolling aliases only — never hardcode numbered 2.x/3.x/4.x/5.x versions.
  gemini: [
    { id: "gemini-flash-lite-latest", label: "Gemini Flash-Lite Latest" },
    { id: "gemini-flash-latest", label: "Gemini Flash Latest" },
    { id: "gemini-pro-latest", label: "Gemini Pro Latest" },
  ],
  openai: [],
  anthropic: [],
  deepl: [
    {
      id: "quality_optimized",
      label: "Quality optimized",
      description: "Prioritizes highest translation quality",
    },
    {
      id: "latency_optimized",
      label: "Latency optimized",
      description: "Prioritizes fastest response times",
    },
  ],
};

export interface AiModelsResult {
  provider: AiTranslationProvider;
  models: AiModelOption[];
  fetchedAt: string;
  source: "live" | "cache" | "fallback";
  warning?: string;
}

interface ModelCacheEntry {
  models: AiModelOption[];
  fetchedAt: string;
}

type ModelCacheMap = Partial<Record<AiTranslationProvider, ModelCacheEntry>>;

const GEMINI_LEGACY_ID_RE = /^gemini-(1\.|2\.0|2\.5)/i;
const GEMINI_EXCLUDED_SUBSTRINGS = [
  "image",
  "banana",
  "tts",
  "audio",
  "speech",
  "transcribe",
  "live",
  "omni",
  "video",
  "vision",
  "veo",
  "imagen",
  "lyria",
  "robotics",
  "computer-use",
  "customtools",
  "decision",
  "embedding",
  "aqa",
  "cyber",
  "deep-research",
  "thinking-exp",
];

const OPENAI_INCLUDED_PREFIX_RE = /^(gpt-|o3|o4|chatgpt-)/i;
const OPENAI_EXCLUDED_SUBSTRINGS = [
  "realtime",
  "audio",
  "transcribe",
  "tts",
  "whisper",
  "dall-e",
  "embedding",
  "moderation",
  "sora",
  "image",
  "vision",
  "search",
  "codex",
  "instruct",
  "deep-research",
  "computer-use",
  "diarize",
];

const ANTHROPIC_EXCLUDED_PREFIXES = ["claude-2", "claude-instant"];

function scoreGeminiModel(id: string): number {
  const lower = id.toLowerCase();
  let score = 0;

  // Prefer evergreen rolling *-latest aliases (Flash-Lite works on both Free and Paid tiers).
  if (lower === "gemini-flash-lite-latest") {
    score += 100;
  } else if (lower === "gemini-flash-latest") {
    score += 98;
  } else if (lower === "gemini-pro-latest") {
    score += 90;
  } else if (lower.endsWith("-latest")) {
    score += 80;
  }

  // Dynamically rank numbered generations (5.x > 4.x > 3.8 > 3.5) with no hardcoded ceiling.
  const versionMatch = lower.match(/^gemini-(\d+)(?:\.(\d+))?/);
  if (versionMatch) {
    const major = Number(versionMatch[1]);
    const minor = Number(versionMatch[2] ?? 0);
    score += major * 10 + minor;
  }

  if (lower.includes("flash-lite") || lower.includes("lite")) {
    score += 5;
  } else if (lower.includes("flash")) {
    score += 6;
  } else if (lower.includes("pro")) {
    score += 4;
  }

  if (lower.includes("preview") || lower.includes("exp")) {
    score -= 10;
  }

  return score;
}

interface GeminiModelsApiResponse {
  models?: Array<{
    name?: string;
    displayName?: string;
    description?: string;
    supportedGenerationMethods?: string[];
  }>;
}

interface OpenAiModelsApiResponse {
  data?: Array<{
    id?: string;
    created?: number;
  }>;
}

interface AnthropicModelsApiResponse {
  data?: Array<{
    id?: string;
    display_name?: string;
    created_at?: string;
  }>;
}

/**
 * Fetches available translation-capable models from the upstream provider API.
 */
export async function fetchProviderModels(
  provider: AiTranslationProvider,
  apiKey: string,
  fetchFn: typeof fetch = fetch
): Promise<AiModelOption[]> {
  if (provider === "deepl") {
    return [...FALLBACK_MODELS_BY_PROVIDER.deepl];
  }

  const trimmedKey = apiKey.trim();
  if (!trimmedKey) {
    throw new Error("API key is required to fetch provider models.");
  }

  if (provider === "gemini") {
    const response = await fetchFn(
      "https://generativelanguage.googleapis.com/v1beta/models",
      {
        method: "GET",
        headers: {
          "x-goog-api-key": trimmedKey,
        },
        signal: AbortSignal.timeout(20000),
      }
    );

    if (!response.ok) {
      const errText = await response.text().catch(() => "");
      throw new Error(
        redactSecret(
          `Gemini models error (${response.status})${
            errText ? `: ${errText.slice(0, 200)}` : ""
          }`,
          trimmedKey
        )
      );
    }

    const data = (await response.json()) as GeminiModelsApiResponse;
    const rawModels = data.models ?? [];

    const filtered = rawModels
      .filter((m) => {
        const methods = m.supportedGenerationMethods ?? [];
        if (!methods.includes("generateContent")) {
          return false;
        }
        const id = (m.name ?? "").replace(/^models\//, "").trim();
        if (!id) {
          return false;
        }
        const lowerId = id.toLowerCase();
        const lowerLabel = (m.displayName ?? "").toLowerCase();
        // Keep only active Gemini text-generation models (exclude Nano Banana, Lyria, Antigravity, legacy 1.x/2.x, etc.).
        if (!lowerId.startsWith("gemini-")) {
          return false;
        }
        if (GEMINI_LEGACY_ID_RE.test(lowerId)) {
          return false;
        }
        return !GEMINI_EXCLUDED_SUBSTRINGS.some(
          (sub) => lowerId.includes(sub) || lowerLabel.includes(sub)
        );
      })
      .map((m) => {
        const id = (m.name ?? "").replace(/^models\//, "").trim();
        return {
          id,
          label: m.displayName?.trim() || id,
          ...(m.description?.trim()
            ? { description: m.description.trim() }
            : {}),
        };
      });

    filtered.sort((a, b) => {
      const scoreDiff = scoreGeminiModel(b.id) - scoreGeminiModel(a.id);
      if (scoreDiff !== 0) {
        return scoreDiff;
      }
      return a.id.localeCompare(b.id);
    });

    return filtered;
  }

  if (provider === "openai") {
    const response = await fetchFn("https://api.openai.com/v1/models", {
      method: "GET",
      headers: {
        Authorization: `Bearer ${trimmedKey}`,
      },
      signal: AbortSignal.timeout(20000),
    });

    if (!response.ok) {
      const errText = await response.text().catch(() => "");
      throw new Error(
        redactSecret(
          `OpenAI models error (${response.status})${
            errText ? `: ${errText.slice(0, 200)}` : ""
          }`,
          trimmedKey
        )
      );
    }

    const data = (await response.json()) as OpenAiModelsApiResponse;
    const rawModels = data.data ?? [];

    const filtered = rawModels
      .filter((m) => {
        const id = (m.id ?? "").trim();
        if (!id || !OPENAI_INCLUDED_PREFIX_RE.test(id)) {
          return false;
        }
        const lower = id.toLowerCase();
        return !OPENAI_EXCLUDED_SUBSTRINGS.some((sub) => lower.includes(sub));
      })
      .sort((a, b) => {
        const timeDiff = (b.created ?? 0) - (a.created ?? 0);
        if (timeDiff !== 0) {
          return timeDiff;
        }
        return (a.id ?? "").localeCompare(b.id ?? "");
      })
      .map((m) => {
        const id = (m.id ?? "").trim();
        return { id, label: id };
      });

    return filtered;
  }

  if (provider === "anthropic") {
    const response = await fetchFn("https://api.anthropic.com/v1/models", {
      method: "GET",
      headers: {
        "x-api-key": trimmedKey,
        "anthropic-version": "2023-06-01",
      },
      signal: AbortSignal.timeout(20000),
    });

    if (!response.ok) {
      const errText = await response.text().catch(() => "");
      throw new Error(
        redactSecret(
          `Anthropic models error (${response.status})${
            errText ? `: ${errText.slice(0, 200)}` : ""
          }`,
          trimmedKey
        )
      );
    }

    const data = (await response.json()) as AnthropicModelsApiResponse;
    const rawModels = data.data ?? [];

    const mapped = rawModels
      .filter((m) => {
        const id = (m.id ?? "").trim().toLowerCase();
        if (!id.startsWith("claude-")) {
          return false;
        }
        return !ANTHROPIC_EXCLUDED_PREFIXES.some((prefix) =>
          id.startsWith(prefix)
        );
      })
      .sort((a, b) => {
        const aTime = a.created_at ? Date.parse(a.created_at) : 0;
        const bTime = b.created_at ? Date.parse(b.created_at) : 0;
        const timeDiff =
          (Number.isFinite(bTime) ? bTime : 0) -
          (Number.isFinite(aTime) ? aTime : 0);
        if (timeDiff !== 0) {
          return timeDiff;
        }
        return (a.id ?? "").localeCompare(b.id ?? "");
      })
      .map((m) => {
        const id = (m.id ?? "").trim();
        return {
          id,
          label: m.display_name?.trim() || id,
        };
      });

    return mapped;
  }

  return [...FALLBACK_MODELS_BY_PROVIDER[provider]];
}

async function readModelsCache(): Promise<ModelCacheMap> {
  try {
    const row = await prisma.setting.findUnique({
      where: { setting_key: AI_MODELS_CACHE_SETTING_KEY },
    });
    if (!row?.setting_value) {
      return {};
    }
    const parsed: unknown = JSON.parse(row.setting_value);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return {};
    }
    return parsed as ModelCacheMap;
  } catch {
    return {};
  }
}

async function writeModelsCacheEntry(
  provider: AiTranslationProvider,
  entry: ModelCacheEntry
): Promise<void> {
  try {
    const current = await readModelsCache();
    const updated: ModelCacheMap = {
      ...current,
      [provider]: entry,
    };
    await prisma.setting.upsert({
      where: { setting_key: AI_MODELS_CACHE_SETTING_KEY },
      update: { setting_value: JSON.stringify(updated) },
      create: {
        setting_key: AI_MODELS_CACHE_SETTING_KEY,
        setting_value: JSON.stringify(updated),
      },
    });
  } catch {
    // Non-fatal: cache write failures must not break model lookup.
  }
}

function isValidCacheEntry(entry: unknown): entry is ModelCacheEntry {
  if (!entry || typeof entry !== "object") {
    return false;
  }
  const candidate = entry as Record<string, unknown>;
  return (
    Array.isArray(candidate.models) &&
    candidate.models.length > 0 &&
    typeof candidate.fetchedAt === "string" &&
    Number.isFinite(Date.parse(candidate.fetchedAt))
  );
}

/**
 * Returns provider model options from persistent DB cache (until manually refreshed),
 * live fetch when forceRefresh is true, or evergreen/empty fallback when uncached.
 */
export async function getAiProviderModels({
  provider,
  forceRefresh = false,
  overrideApiKey,
  fetchFn,
}: {
  provider: AiTranslationProvider;
  forceRefresh?: boolean;
  overrideApiKey?: string;
  fetchFn?: typeof fetch;
}): Promise<AiModelsResult> {
  if (provider === "deepl") {
    return {
      provider: "deepl",
      models: [...FALLBACK_MODELS_BY_PROVIDER.deepl],
      fetchedAt: new Date().toISOString(),
      source: "cache",
    };
  }

  const trimmedOverride = overrideApiKey?.trim();
  const cacheMap = await readModelsCache();
  const cachedEntry = isValidCacheEntry(cacheMap[provider])
    ? cacheMap[provider]
    : undefined;

  // Persistent manual-refresh cache: never call upstream automatically on settings page visit.
  if (!forceRefresh && !trimmedOverride) {
    if (cachedEntry) {
      return {
        provider,
        models: cachedEntry.models,
        fetchedAt: cachedEntry.fetchedAt,
        source: "cache",
      };
    }

    const { resolveAiTranslationRuntimeConfig } = await import("./config");
    const runtime = await resolveAiTranslationRuntimeConfig({ provider });
    const hasKey = Boolean(runtime.apiKey?.trim());

    return {
      provider,
      models: [...FALLBACK_MODELS_BY_PROVIDER[provider]],
      fetchedAt: new Date().toISOString(),
      source: "fallback",
      warning: hasKey
        ? "Click Refresh models to load available text models."
        : provider === "gemini"
        ? "No API key configured; showing rolling Gemini aliases."
        : "Enter and save an API key, then click Refresh models to load available text models.",
    };
  }

  let apiKey = trimmedOverride;
  if (!apiKey) {
    const { resolveAiTranslationRuntimeConfig } = await import("./config");
    const runtime = await resolveAiTranslationRuntimeConfig({ provider });
    apiKey = runtime.apiKey?.trim();
  }

  if (!apiKey) {
    return {
      provider,
      models: [...FALLBACK_MODELS_BY_PROVIDER[provider]],
      fetchedAt: new Date().toISOString(),
      source: "fallback",
      warning:
        provider === "gemini"
          ? "No API key configured; showing rolling Gemini aliases."
          : "Enter and save an API key, then click Refresh models to load available text models.",
    };
  }

  try {
    const liveModels = await fetchProviderModels(provider, apiKey, fetchFn);
    if (liveModels.length > 0) {
      const fetchedAt = new Date().toISOString();
      // Never poison the shared cache with results fetched via a temporary override key.
      if (!trimmedOverride) {
        await writeModelsCacheEntry(provider, {
          models: liveModels,
          fetchedAt,
        });
      }
      return {
        provider,
        models: liveModels,
        fetchedAt,
        source: "live",
      };
    }

    if (cachedEntry) {
      return {
        provider,
        models: cachedEntry.models,
        fetchedAt: cachedEntry.fetchedAt,
        source: "cache",
        warning: "Provider returned no models; showing cached list.",
      };
    }

    return {
      provider,
      models: [...FALLBACK_MODELS_BY_PROVIDER[provider]],
      fetchedAt: new Date().toISOString(),
      source: "fallback",
      warning: "Provider returned no models; showing default models.",
    };
  } catch (err: unknown) {
    const rawMsg =
      err instanceof Error ? err.message : "Failed to fetch models.";
    const safeMsg = redactSecret(rawMsg, apiKey).slice(0, 200);

    if (cachedEntry) {
      return {
        provider,
        models: cachedEntry.models,
        fetchedAt: cachedEntry.fetchedAt,
        source: "cache",
        warning: `Could not refresh models (${safeMsg}); showing cached list.`,
      };
    }

    return {
      provider,
      models: [...FALLBACK_MODELS_BY_PROVIDER[provider]],
      fetchedAt: new Date().toISOString(),
      source: "fallback",
      warning: `Could not refresh models (${safeMsg}); showing default models.`,
    };
  }
}
