import { randomUUID } from "crypto";
import { prisma } from "@cms/db";
import {
  AiTranslationLogEntry,
  AiTranslationLogType,
  AiTranslationProvider,
  AiTranslationStatusSummary,
} from "@cms/types/settings";

export const AI_TRANSLATION_LOGS_SETTING_KEY = "ai_translation_logs";
export const AI_TRANSLATION_LOGS_MAX_ENTRIES = 150;

const MAX_ERROR_LENGTH = 240;

export interface AppendAiTranslationLogInput {
  type: AiTranslationLogType;
  success: boolean;
  provider: AiTranslationProvider;
  model: string;
  httpStatus?: number;
  durationMs?: number;
  sourceLang?: string;
  targetLang?: string;
  error?: string;
  timestamp?: string;
}

export interface AiTranslationLogsResult {
  logs: AiTranslationLogEntry[];
  totalCount: number;
  summary: AiTranslationStatusSummary;
}

function isValidLogEntry(item: unknown): item is AiTranslationLogEntry {
  if (!item || typeof item !== "object" || Array.isArray(item)) {
    return false;
  }
  const rec = item as Record<string, unknown>;
  return (
    typeof rec.id === "string" &&
    (rec.type === "test" || rec.type === "translation") &&
    typeof rec.success === "boolean" &&
    typeof rec.provider === "string" &&
    typeof rec.model === "string" &&
    typeof rec.timestamp === "string"
  );
}

async function readStoredLogs(): Promise<AiTranslationLogEntry[]> {
  try {
    const row = await prisma.setting.findUnique({
      where: { setting_key: AI_TRANSLATION_LOGS_SETTING_KEY },
    });
    if (!row?.setting_value) {
      return [];
    }
    const parsed: unknown = JSON.parse(row.setting_value);
    if (!Array.isArray(parsed)) {
      return [];
    }
    return parsed.filter(isValidLogEntry);
  } catch {
    return [];
  }
}

export function computeAiStatusSummary(
  logs: AiTranslationLogEntry[],
  activeProvider?: AiTranslationProvider,
  activeModel?: string
): AiTranslationStatusSummary {
  let latestTestSuccess: AiTranslationLogEntry | null = null;
  let latestTestError: AiTranslationLogEntry | null = null;
  let latestTranslationSuccess: AiTranslationLogEntry | null = null;
  let latestTranslationError: AiTranslationLogEntry | null = null;
  let latestActiveEntry: AiTranslationLogEntry | null = null;

  const normalizedModel = activeModel?.trim() || "";

  for (const entry of logs) {
    if (entry.type === "test") {
      if (entry.success && !latestTestSuccess) {
        latestTestSuccess = entry;
      } else if (!entry.success && !latestTestError) {
        latestTestError = entry;
      }
    } else if (entry.type === "translation") {
      if (entry.success && !latestTranslationSuccess) {
        latestTranslationSuccess = entry;
      } else if (!entry.success && !latestTranslationError) {
        latestTranslationError = entry;
      }
    }

    if (
      !latestActiveEntry &&
      activeProvider &&
      normalizedModel &&
      entry.provider === activeProvider &&
      entry.model === normalizedModel
    ) {
      latestActiveEntry = entry;
    }
  }

  const activeModelStatus: "healthy" | "failing" | "untested" =
    !latestActiveEntry
      ? "untested"
      : latestActiveEntry.success
      ? "healthy"
      : "failing";

  return {
    latestTestSuccess,
    latestTestError,
    latestTranslationSuccess,
    latestTranslationError,
    activeModelStatus,
    activeModelLastCheckedAt: latestActiveEntry?.timestamp ?? null,
  };
}

/**
 * Appends an AI test or translation log entry, capped strictly to the newest 150 entries.
 * Non-fatal: logging failures must never break translation responses.
 */
export async function appendAiTranslationLog(
  input: AppendAiTranslationLogInput
): Promise<AiTranslationLogEntry | null> {
  try {
    const existing = await readStoredLogs();
    const errorText =
      typeof input.error === "string" && input.error.trim()
        ? input.error.trim().slice(0, MAX_ERROR_LENGTH)
        : undefined;

    const entry: AiTranslationLogEntry = {
      id: randomUUID(),
      type: input.type,
      success: input.success,
      provider: input.provider,
      model: input.model.trim() || "unknown",
      timestamp: input.timestamp || new Date().toISOString(),
      ...(typeof input.httpStatus === "number"
        ? { httpStatus: input.httpStatus }
        : {}),
      ...(typeof input.durationMs === "number"
        ? { durationMs: Math.max(0, Math.round(input.durationMs)) }
        : {}),
      ...(input.sourceLang ? { sourceLang: input.sourceLang } : {}),
      ...(input.targetLang ? { targetLang: input.targetLang } : {}),
      ...(errorText ? { error: errorText } : {}),
    };

    const next = [entry, ...existing].slice(0, AI_TRANSLATION_LOGS_MAX_ENTRIES);

    await prisma.setting.upsert({
      where: { setting_key: AI_TRANSLATION_LOGS_SETTING_KEY },
      update: { setting_value: JSON.stringify(next) },
      create: {
        setting_key: AI_TRANSLATION_LOGS_SETTING_KEY,
        setting_value: JSON.stringify(next),
      },
    });

    return entry;
  } catch {
    return null;
  }
}

/**
 * Reads bounded AI logs and computes direct status timestamps and active model health.
 */
export async function getAiTranslationLogs(options?: {
  limit?: number;
  activeProvider?: AiTranslationProvider;
  activeModel?: string;
}): Promise<AiTranslationLogsResult> {
  const allLogs = await readStoredLogs();
  const rawLimit = options?.limit;
  const limit =
    typeof rawLimit === "number" && Number.isFinite(rawLimit) && rawLimit > 0
      ? Math.min(Math.floor(rawLimit), AI_TRANSLATION_LOGS_MAX_ENTRIES)
      : AI_TRANSLATION_LOGS_MAX_ENTRIES;

  return {
    logs: allLogs.slice(0, limit),
    totalCount: allLogs.length,
    summary: computeAiStatusSummary(
      allLogs,
      options?.activeProvider,
      options?.activeModel
    ),
  };
}

/**
 * Clears all stored AI test and translation activity logs.
 */
export async function clearAiTranslationLogs(): Promise<void> {
  await prisma.setting.upsert({
    where: { setting_key: AI_TRANSLATION_LOGS_SETTING_KEY },
    update: { setting_value: "[]" },
    create: {
      setting_key: AI_TRANSLATION_LOGS_SETTING_KEY,
      setting_value: "[]",
    },
  });
}
