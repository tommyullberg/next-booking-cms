"use client";

import React, { useCallback, useEffect, useId, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import {
  Activity,
  CheckCircle2,
  Clock,
  KeyRound,
  Languages,
  Loader2,
  Lock,
  RefreshCw,
  Save,
  Sparkles,
  Trash2,
  XCircle,
} from "lucide-react";
import {
  Alert,
  AlertDescription,
  Badge,
  Button,
  Card,
  FormField,
  Input,
  Label,
  NativeSelect,
  SegmentedControl,
  Switch,
} from "@cms/components/ui";
import { useConfirm } from "@cms/components/confirm";
import { cn } from "@cms/utils/cn";
import {
  AI_REQUEST_TIMEOUT_OPTIONS,
  AiApiKeySource,
  AiModelOption,
  AiTranslationAdminSettings,
  AiTranslationLogEntry,
  AiTranslationProvider,
  AiTranslationStatusSummary,
  DEFAULT_AI_TRANSLATION_SETTINGS,
} from "@cms/types/settings";

const DEFAULT_LOG_PREVIEW_COUNT = 5;
const DEFAULT_TEST_TIMEOUT_MS = 35000;
const MAX_TEST_TIMEOUT_MS = 140000;

interface AiLogsApiResponse {
  logs: AiTranslationLogEntry[];
  totalCount: number;
  summary: AiTranslationStatusSummary;
}

const CUSTOM_MODEL_VALUE = "__custom__";

type ModelsSource = "live" | "cache" | "fallback";

interface AiModelsApiResponse {
  provider: AiTranslationProvider;
  models: AiModelOption[];
  fetchedAt: string;
  source: ModelsSource;
  warning?: string;
  error?: string;
}

interface AiTestApiResponse {
  success: boolean;
  provider?: AiTranslationProvider;
  model?: string;
  sample?: string;
  timedOut?: boolean;
  timeoutMs?: number;
  error?: string;
}

interface FeedbackMessage {
  variant: "success" | "destructive" | "warning";
  text: string;
  detail?: string;
  timedOut?: boolean;
  lastTimeoutMs?: number;
}

const PROVIDER_OPTIONS = [
  { value: "gemini", labelKey: "providerGemini" },
  { value: "openai", labelKey: "providerOpenai" },
  { value: "anthropic", labelKey: "providerAnthropic" },
  { value: "deepl", labelKey: "providerDeepl" },
] as const satisfies ReadonlyArray<{
  value: AiTranslationProvider;
  labelKey: "providerGemini" | "providerOpenai" | "providerAnthropic" | "providerDeepl";
}>;

const PROVIDER_DISPLAY_NAMES: Record<AiTranslationProvider, string> = {
  gemini: "Google Gemini",
  openai: "OpenAI",
  anthropic: "Anthropic Claude",
  deepl: "DeepL",
};

function formatLogDateTime(isoString: string | null | undefined): string {
  if (!isoString) return "—";
  const d = new Date(isoString);
  if (Number.isNaN(d.getTime())) return "—";
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
}

function formatFetchedTimestamp(isoString: string | null): string | null {
  if (!isoString) return null;
  const parsed = new Date(isoString);
  if (Number.isNaN(parsed.getTime())) return null;
  try {
    return parsed.toLocaleString(undefined, {
      dateStyle: "short",
      timeStyle: "short",
    });
  } catch {
    return parsed.toISOString();
  }
}

export function AiTranslationSettingsCard() {
  const t = useTranslations("settings.aiTranslation");
  const { confirm } = useConfirm();
  const enableSwitchId = useId();
  const modelSelectId = useId();
  const apiKeyInputId = useId();

  // Settings load state
  const [isLoading, setIsLoading] = useState(true);
  const [isForbidden, setIsForbidden] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  // Persisted / editable settings state
  const [enabled, setEnabled] = useState<boolean>(DEFAULT_AI_TRANSLATION_SETTINGS.enabled);
  const [provider, setProvider] = useState<AiTranslationProvider>(
    DEFAULT_AI_TRANSLATION_SETTINGS.provider
  );
  const [savedProvider, setSavedProvider] = useState<AiTranslationProvider>(
    DEFAULT_AI_TRANSLATION_SETTINGS.provider
  );
  const [savedModel, setSavedModel] = useState<string>(
    DEFAULT_AI_TRANSLATION_SETTINGS.model
  );
  const [model, setModel] = useState<string>(DEFAULT_AI_TRANSLATION_SETTINGS.model);
  const [customModel, setCustomModel] = useState<string>("");
  const [isCustomModel, setIsCustomModel] = useState<boolean>(false);
  const [variantCount, setVariantCount] = useState<1 | 3>(
    DEFAULT_AI_TRANSLATION_SETTINGS.variantCount
  );
  const [requestTimeoutMs, setRequestTimeoutMs] = useState<number>(
    DEFAULT_TEST_TIMEOUT_MS
  );
  const [configured, setConfigured] = useState<boolean>(
    DEFAULT_AI_TRANSLATION_SETTINGS.configured
  );
  const [hasApiKey, setHasApiKey] = useState<boolean>(false);
  const [maskedApiKey, setMaskedApiKey] = useState<string | null>(null);
  const [keySource, setKeySource] = useState<AiApiKeySource>("none");

  // Unsaved API key input (never pre-populated with real secrets)
  const [apiKeyInput, setApiKeyInput] = useState<string>("");
  const [isEditingApiKey, setIsEditingApiKey] = useState<boolean>(false);

  // Dynamic models state
  const [models, setModels] = useState<AiModelOption[]>([]);
  const [modelsSource, setModelsSource] = useState<ModelsSource | null>(null);
  const [modelsFetchedAt, setModelsFetchedAt] = useState<string | null>(null);
  const [modelsWarning, setModelsWarning] = useState<string | null>(null);
  const [isLoadingModels, setIsLoadingModels] = useState<boolean>(false);
  const [isRefreshingModels, setIsRefreshingModels] = useState<boolean>(false);
  const [modelsError, setModelsError] = useState<string | null>(null);

  // Action states
  const [isSaving, setIsSaving] = useState<boolean>(false);
  const [isTesting, setIsTesting] = useState<boolean>(false);
  const [isClearingKey, setIsClearingKey] = useState<boolean>(false);
  const [isClearingLogs, setIsClearingLogs] = useState<boolean>(false);
  const [saveFeedback, setSaveFeedback] = useState<FeedbackMessage | null>(null);
  const [testFeedback, setTestFeedback] = useState<FeedbackMessage | null>(null);

  // Activity log & status summary state
  const [logs, setLogs] = useState<AiTranslationLogEntry[]>([]);
  const [logsTotalCount, setLogsTotalCount] = useState<number>(0);
  const [logSummary, setLogSummary] = useState<AiTranslationStatusSummary | null>(null);
  const [showAllLogs, setShowAllLogs] = useState<boolean>(false);

  // Refs to avoid stale async responses and preserve saved model on initial fetch
  const modelsRequestIdRef = useRef(0);
  const selectFirstModelOnNextFetchRef = useRef(false);
  const activeModelRef = useRef<string>(model);
  const isCustomModelRef = useRef<boolean>(isCustomModel);
  const customModelRef = useRef<string>(customModel);

  useEffect(() => {
    activeModelRef.current = model;
  }, [model]);

  useEffect(() => {
    isCustomModelRef.current = isCustomModel;
  }, [isCustomModel]);

  useEffect(() => {
    customModelRef.current = customModel;
  }, [customModel]);

  const applyAdminSettings = useCallback((data: AiTranslationAdminSettings) => {
    setEnabled(Boolean(data.enabled));
    setProvider(data.provider);
    setSavedProvider(data.provider);
    setSavedModel(data.model || "");
    setModel(data.model || "");
    activeModelRef.current = data.model || "";
    setVariantCount(data.variantCount === 1 ? 1 : 3);
    setRequestTimeoutMs(
      typeof data.requestTimeoutMs === "number"
        ? data.requestTimeoutMs
        : DEFAULT_TEST_TIMEOUT_MS
    );
    setConfigured(Boolean(data.configured));
    setHasApiKey(Boolean(data.hasApiKey));
    setMaskedApiKey(data.maskedApiKey ?? null);
    setKeySource(data.keySource ?? "none");
  }, []);

  const loadLogs = useCallback(async () => {
    try {
      const res = await fetch("/api/cms/ai/logs?limit=150", { method: "GET" });
      if (!res.ok) return;
      const data = (await res.json()) as AiLogsApiResponse;
      setLogs(Array.isArray(data.logs) ? data.logs : []);
      setLogsTotalCount(typeof data.totalCount === "number" ? data.totalCount : 0);
      setLogSummary(data.summary ?? null);
    } catch {
      // Non-fatal: status panel gracefully shows untested state if log load fails.
    }
  }, []);

  const syncModelSelectionWithList = useCallback(
    (nextModels: AiModelOption[], preferFirst: boolean) => {
      if (nextModels.length === 0) {
        if (preferFirst || !activeModelRef.current.trim()) {
          setModel("");
          setCustomModel("");
          setIsCustomModel(false);
        } else {
          setCustomModel(activeModelRef.current);
          setIsCustomModel(true);
        }
        return;
      }

      if (preferFirst) {
        setModel(nextModels[0].id);
        setCustomModel("");
        setIsCustomModel(false);
        return;
      }

      const currentId = isCustomModelRef.current
        ? customModelRef.current.trim()
        : activeModelRef.current.trim();

      if (!currentId) {
        setModel(nextModels[0].id);
        setCustomModel("");
        setIsCustomModel(false);
        return;
      }

      const matchesList = nextModels.some((item) => item.id === currentId);
      if (matchesList) {
        setModel(currentId);
        setCustomModel("");
        setIsCustomModel(false);
      } else {
        setCustomModel(currentId);
        setIsCustomModel(true);
      }
    },
    []
  );

  const loadModels = useCallback(
    async (
      targetProvider: AiTranslationProvider,
      options?: { forceRefresh?: boolean; apiKey?: string; preferFirst?: boolean }
    ) => {
      const requestId = ++modelsRequestIdRef.current;
      const forceRefresh = Boolean(options?.forceRefresh);
      const preferFirst = Boolean(options?.preferFirst);

      if (forceRefresh) {
        setIsRefreshingModels(true);
      } else {
        setIsLoadingModels(true);
      }
      setModelsError(null);

      try {
        const res = forceRefresh
          ? await fetch("/api/cms/ai/models", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                provider: targetProvider,
                forceRefresh: true,
                apiKey: options?.apiKey || undefined,
              }),
            })
          : await fetch(
              `/api/cms/ai/models?provider=${encodeURIComponent(targetProvider)}`,
              { method: "GET" }
            );

        if (requestId !== modelsRequestIdRef.current) return;

        if (!res.ok) {
          const errorPayload = (await res.json().catch(() => null)) as {
            error?: string;
          } | null;
          setModelsError(errorPayload?.error || t("modelsRefreshError"));
          return;
        }

        const data = (await res.json()) as AiModelsApiResponse;
        const fetchedModels = Array.isArray(data.models) ? data.models : [];

        setModels(fetchedModels);
        setModelsSource(data.source ?? null);
        setModelsFetchedAt(data.fetchedAt ?? null);
        setModelsWarning(data.warning ?? null);

        syncModelSelectionWithList(fetchedModels, preferFirst);
      } catch {
        if (requestId !== modelsRequestIdRef.current) return;
        setModelsError(t("modelsRefreshError"));
      } finally {
        if (requestId === modelsRequestIdRef.current) {
          setIsLoadingModels(false);
          setIsRefreshingModels(false);
        }
      }
    },
    [syncModelSelectionWithList, t]
  );

  // Initial settings load
  useEffect(() => {
    let cancelled = false;

    async function fetchAdminSettings() {
      setIsLoading(true);
      setIsForbidden(false);
      setLoadError(null);
      try {
        const res = await fetch("/api/cms/ai/settings", { method: "GET" });
        if (cancelled) return;

        if (res.status === 403) {
          setIsForbidden(true);
          return;
        }

        if (!res.ok) {
          const errorPayload = (await res.json().catch(() => null)) as {
            error?: string;
          } | null;
          setLoadError(errorPayload?.error || t("loadError"));
          return;
        }

        const data = (await res.json()) as AiTranslationAdminSettings;
        applyAdminSettings(data);
      } catch {
        if (!cancelled) {
          setLoadError(t("loadError"));
        }
      } finally {
        if (!cancelled) {
          setIsLoading(false);
        }
      }
    }

    fetchAdminSettings();
    return () => {
      cancelled = true;
    };
  }, [applyAdminSettings, t]);

  // Fetch models and status logs after initial settings load completes
  useEffect(() => {
    if (isLoading || isForbidden || loadError) return;
    loadLogs();
  }, [isLoading, isForbidden, loadError, loadLogs]);

  const effectiveModel = (isCustomModel ? customModel : model).trim();
  const isDeepl = provider === "deepl";
  const isSameAsSavedProvider = provider === savedProvider;
  const displayedKeySource: AiApiKeySource = isSameAsSavedProvider ? keySource : "none";
  const displayedMaskedKey = isSameAsSavedProvider ? maskedApiKey : null;
  const displayedHasKey = isSameAsSavedProvider && hasApiKey;

  useEffect(() => {
    if (isLoading || isForbidden || loadError || !displayedHasKey) return;
    const preferFirst = selectFirstModelOnNextFetchRef.current;
    selectFirstModelOnNextFetchRef.current = false;
    loadModels(provider, { preferFirst });
  }, [provider, displayedHasKey, isLoading, isForbidden, loadError, loadModels]);

  const handleProviderChange = (nextProvider: AiTranslationProvider) => {
    if (nextProvider === provider) return;
    setApiKeyInput("");
    setIsEditingApiKey(false);
    setSaveFeedback(null);
    setTestFeedback(null);
    setModelsError(null);
    setModelsWarning(null);
    setIsCustomModel(false);
    setCustomModel("");
    if (nextProvider === savedProvider) {
      setModel(savedModel);
      activeModelRef.current = savedModel;
      selectFirstModelOnNextFetchRef.current = false;
    } else {
      setModel("");
      activeModelRef.current = "";
      setModels([]);
      setModelsSource(null);
      setModelsFetchedAt(null);
      selectFirstModelOnNextFetchRef.current = true;
    }
    setProvider(nextProvider);
  };

  const handleModelSelectChange = (value: string) => {
    setSaveFeedback(null);
    setTestFeedback(null);
    if (value === CUSTOM_MODEL_VALUE) {
      setIsCustomModel(true);
      if (!customModel && model) {
        setCustomModel(model);
      }
      return;
    }
    setIsCustomModel(false);
    setCustomModel("");
    setModel(value);
  };

  const handleRefreshModels = async () => {
    await loadModels(provider, {
      forceRefresh: true,
      apiKey: apiKeyInput.trim() || undefined,
      preferFirst: false,
    });
  };

  const handleClearApiKey = async () => {
    const confirmed = await confirm({
      title: t("clearKeyConfirmTitle"),
      description: t("clearKeyConfirmDesc"),
      confirmLabel: t("clearKeyConfirmBtn"),
      variant: "destructive",
    });
    if (!confirmed) return;

    setIsClearingKey(true);
    setSaveFeedback(null);
    setTestFeedback(null);

    try {
      const res = await fetch("/api/cms/ai/settings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ clearApiKey: true }),
      });

      if (!res.ok) {
        const errorPayload = (await res.json().catch(() => null)) as {
          error?: string;
        } | null;
        setSaveFeedback({
          variant: "destructive",
          text: errorPayload?.error || t("clearKeyError"),
        });
        return;
      }

      const data = (await res.json()) as AiTranslationAdminSettings;
      applyAdminSettings(data);
      setApiKeyInput("");
      setIsEditingApiKey(false);
      setSaveFeedback({ variant: "success", text: t("clearKeySuccess") });
    } catch {
      setSaveFeedback({ variant: "destructive", text: t("clearKeyError") });
    } finally {
      setIsClearingKey(false);
    }
  };

  const handleTestConnection = async (overrideTimeoutMs?: number) => {
    setIsTesting(true);
    setTestFeedback(null);

    const effectiveTimeoutMs =
      typeof overrideTimeoutMs === "number"
        ? overrideTimeoutMs
        : requestTimeoutMs;

    try {
      const res = await fetch("/api/cms/ai/test", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          provider,
          model: effectiveModel || undefined,
          apiKey: apiKeyInput.trim() || undefined,
          timeoutMs: effectiveTimeoutMs,
        }),
      });

      const data = (await res.json().catch(() => null)) as AiTestApiResponse | null;
      if (!res.ok || !data?.success) {
        const errorText = data?.error || t("testError");
        const timedOut =
          Boolean(data?.timedOut) || /timeout/i.test(errorText);
        const lastTimeoutMs = data?.timeoutMs ?? effectiveTimeoutMs;
        setTestFeedback({
          variant: "destructive",
          text: errorText,
          timedOut,
          lastTimeoutMs,
        });
        return;
      }

      const providerName = PROVIDER_DISPLAY_NAMES[data.provider ?? provider];
      setTestFeedback({
        variant: "success",
        text: t("testSuccess", { provider: providerName }),
        detail: data.sample ? t("testSuccessSample", { sample: data.sample }) : undefined,
      });
    } catch {
      setTestFeedback({ variant: "destructive", text: t("testError") });
    } finally {
      setIsTesting(false);
      await loadLogs();
    }
  };

  const handleClearLogs = async () => {
    const confirmed = await confirm({
      title: t("clearLogConfirmTitle"),
      description: t("clearLogConfirmDesc"),
      confirmLabel: t("clearLogConfirmBtn"),
      variant: "destructive",
    });
    if (!confirmed) return;

    setIsClearingLogs(true);
    try {
      const res = await fetch("/api/cms/ai/logs", { method: "DELETE" });
      if (res.ok) {
        setShowAllLogs(false);
        await loadLogs();
      }
    } finally {
      setIsClearingLogs(false);
    }
  };

  const handleSaveSettings = async () => {
    setIsSaving(true);
    setSaveFeedback(null);

    try {
      const trimmedKey = apiKeyInput.trim();
      const providerChanged = provider !== savedProvider;
      const res = await fetch("/api/cms/ai/settings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          enabled,
          provider,
          model: providerChanged ? undefined : effectiveModel || undefined,
          variantCount: isDeepl ? 1 : variantCount,
          requestTimeoutMs,
          ...(trimmedKey ? { apiKey: trimmedKey } : {}),
        }),
      });

      if (!res.ok) {
        const errorPayload = (await res.json().catch(() => null)) as {
          error?: string;
        } | null;
        setSaveFeedback({
          variant: "destructive",
          text: errorPayload?.error || t("saveError"),
        });
        return;
      }

      const data = (await res.json()) as AiTranslationAdminSettings;
      applyAdminSettings(data);
      setApiKeyInput("");
      setIsEditingApiKey(false);
      setSaveFeedback({
        variant: "success",
        text: data.model
          ? t("saveSuccessWithModel", {
              model: data.model,
              provider: PROVIDER_DISPLAY_NAMES[data.provider],
            })
          : t("saveSuccess"),
      });

      // Refresh active model health summary and live filtered models if needed.
      await loadLogs();
      if ((trimmedKey || providerChanged) && data.hasApiKey) {
        await loadModels(data.provider, {
          forceRefresh: true,
          preferFirst: !data.model,
        });
      }
    } catch {
      setSaveFeedback({ variant: "destructive", text: t("saveError") });
    } finally {
      setIsSaving(false);
    }
  };

  const formattedFetchedAt = formatFetchedTimestamp(modelsFetchedAt);
  const modelsSourceLabel =
    modelsSource === "live"
      ? t("modelsSourceLive")
      : modelsSource === "cache"
        ? t("modelsSourceCache")
        : modelsSource === "fallback"
          ? t("modelsSourceFallback")
          : null;

  // Render subtle notice for non-admin users (403)
  if (isForbidden) {
    return (
      <Card variant="admin" className="p-6">
        <div className="flex items-start gap-3">
          <div className="w-9 h-9 rounded-xl bg-slate-800/80 border border-slate-700/80 flex items-center justify-center text-slate-400 shrink-0">
            <Lock className="cms-icon-md" />
          </div>
          <div>
            <h2 className="text-base font-semibold text-white">{t("title")}</h2>
            <p className="mt-1 text-xs text-slate-400 leading-relaxed">
              {t("adminOnlyTitle")} — {t("adminOnlyDesc")}
            </p>
          </div>
        </div>
      </Card>
    );
  }

  return (
    <Card variant="admin" className="p-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 mb-5 pb-4 border-b border-slate-800/80">
        <div className="flex items-start gap-3">
          <div className="w-9 h-9 rounded-xl bg-sky-500/10 border border-sky-500/20 flex items-center justify-center text-sky-400 shrink-0">
            <Languages className="cms-icon-md" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-base font-semibold text-white">{t("title")}</h2>
              {!isLoading && !loadError && (
                <>
                  <Badge
                    variant={enabled ? "adminSuccess" : "adminMuted"}
                    size="sm"
                  >
                    {enabled ? t("enabledBadge") : t("disabledBadge")}
                  </Badge>
                  <Badge
                    variant={configured ? "adminAccent" : "adminWarning"}
                    size="sm"
                  >
                    {configured ? t("configuredBadge") : t("notConfiguredBadge")}
                  </Badge>
                </>
              )}
            </div>
            <p className="mt-0.5 text-xs text-slate-400 leading-relaxed">
              {t("description")}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3 shrink-0 self-start sm:self-center">
          <Label
            htmlFor={enableSwitchId}
            variant="admin"
            className="text-xs font-medium text-slate-300 cursor-pointer whitespace-nowrap"
          >
            {t("enableLabel")}
          </Label>
          <Switch
            id={enableSwitchId}
            checked={enabled}
            disabled={isLoading || Boolean(loadError)}
            onCheckedChange={(checked) => {
              setEnabled(checked);
              setSaveFeedback(null);
            }}
          />
        </div>
      </div>

      {isLoading ? (
        <div className="flex items-center gap-2 py-6 text-xs text-slate-400">
          <Loader2 className="w-4 h-4 animate-spin text-sky-400" />
          <span>{t("modelsLoading")}</span>
        </div>
      ) : loadError ? (
        <Alert variant="destructive">
          <AlertDescription>{loadError}</AlertDescription>
        </Alert>
      ) : (
        <div className="space-y-6">
          {/* Provider, Timeout & Variant Count */}
          <div className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <FormField
                label={t("providerLabel")}
                labelVariant="admin"
                labelClassName="font-semibold"
                description={t("providerHelp")}
              >
                <NativeSelect
                  variant="admin"
                  size="sm"
                  value={provider}
                  onChange={(e) =>
                    handleProviderChange(e.target.value as AiTranslationProvider)
                  }
                >
                  {PROVIDER_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {t(opt.labelKey)}
                    </option>
                  ))}
                </NativeSelect>
              </FormField>

              <FormField
                label={t("timeoutLabel")}
                labelVariant="admin"
                labelClassName="font-semibold"
                description={t("timeoutHelp")}
              >
                <NativeSelect
                  variant="admin"
                  size="sm"
                  value={String(requestTimeoutMs)}
                  onChange={(e) => {
                    const parsed = Number(e.target.value);
                    if (Number.isFinite(parsed)) {
                      setRequestTimeoutMs(parsed);
                      setSaveFeedback(null);
                      setTestFeedback(null);
                    }
                  }}
                >
                  {AI_REQUEST_TIMEOUT_OPTIONS.map((ms) => {
                    const seconds = Math.round(ms / 1000);
                    return (
                      <option key={ms} value={String(ms)}>
                        {ms === DEFAULT_TEST_TIMEOUT_MS
                          ? t("timeoutOptionDefault", { seconds })
                          : t("timeoutOption", { seconds })}
                      </option>
                    );
                  })}
                </NativeSelect>
              </FormField>
            </div>

            <div className="max-w-md">
              <span className="block text-xs font-semibold text-slate-300 mb-1.5">
                {t("variantCountLabel")}
              </span>
              <SegmentedControl<1 | 3>
                size="sm"
                aria-label={t("variantCountLabel")}
                disabled={isDeepl}
                value={isDeepl ? 1 : variantCount}
                onChange={(val) => {
                  setVariantCount(val);
                  setSaveFeedback(null);
                }}
                options={[
                  { value: 3, label: t("variantCountThree") },
                  { value: 1, label: t("variantCountOne") },
                ]}
                className="w-full justify-between"
              />
              <p className="mt-1.5 text-[0.6875rem] text-slate-500">
                {isDeepl ? t("deeplSingleNote") : t("variantCountHelp")}
              </p>
            </div>
          </div>

          {/* API Key Management */}
          <div className="space-y-3 pt-4 border-t border-slate-800/70">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <Label
                htmlFor={apiKeyInputId}
                variant="admin"
                className="font-semibold flex items-center gap-1.5"
              >
                <KeyRound className="w-3.5 h-3.5 text-sky-400" />
                <span>
                  {t("apiKeyLabel", {
                    provider: PROVIDER_DISPLAY_NAMES[provider],
                  })}
                </span>
              </Label>

              {!displayedHasKey && (
                <Badge variant="adminMuted" size="sm">
                  {t("apiKeyNotSet")}
                </Badge>
              )}
            </div>

            {displayedHasKey && (
              <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/5 px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-start gap-2.5 min-w-0">
                  <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                  <div className="space-y-1.5 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-xs font-semibold text-white">
                        {displayedKeySource === "admin"
                          ? t("apiKeySavedTitle")
                          : t("apiKeyEnvTitle")}
                      </span>
                      <Badge
                        variant={
                          displayedKeySource === "admin"
                            ? "adminSuccess"
                            : "adminAccent"
                        }
                        size="xs"
                      >
                        {displayedKeySource === "admin"
                          ? t("apiKeySourceAdmin")
                          : t("apiKeySourceEnv")}
                      </Badge>
                    </div>
                    {displayedMaskedKey && (
                      <div className="inline-flex items-center rounded-md border border-emerald-500/30 bg-slate-950/80 px-2.5 py-1 font-mono text-xs font-semibold tracking-wider text-emerald-300">
                        {displayedMaskedKey}
                      </div>
                    )}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <Button
                    type="button"
                    variant="adminSecondary"
                    size="xs"
                    disabled={isClearingKey || isSaving}
                    onClick={() => {
                      if (isEditingApiKey) {
                        setApiKeyInput("");
                        setIsEditingApiKey(false);
                      } else {
                        setIsEditingApiKey(true);
                      }
                    }}
                  >
                    <span>
                      {isEditingApiKey
                        ? t("cancelChangeApiKey")
                        : t("changeApiKey")}
                    </span>
                  </Button>
                  {displayedKeySource === "admin" && (
                    <Button
                      type="button"
                      variant="adminOutlineDestructive"
                      size="xs"
                      disabled={isClearingKey || isSaving}
                      loading={isClearingKey}
                      onClick={handleClearApiKey}
                    >
                      <Trash2 className="w-3 h-3" />
                      <span>{t("clearKey")}</span>
                    </Button>
                  )}
                </div>
              </div>
            )}

            {(!displayedHasKey || isEditingApiKey) && (
              <Input
                id={apiKeyInputId}
                type="password"
                variant="admin"
                size="sm"
                autoComplete="new-password"
                value={apiKeyInput}
                placeholder={t("apiKeyPlaceholder")}
                onChange={(e) => {
                  setApiKeyInput(e.target.value);
                  setSaveFeedback(null);
                  setTestFeedback(null);
                }}
              />
            )}
            <p className="text-[0.6875rem] text-slate-500">{t("apiKeyHelp")}</p>
          </div>

          {/* Model Selection & Refresh */}
          {displayedHasKey && (
            <div className="space-y-3 pt-4 border-t border-slate-800/70">
              <div className="flex flex-col sm:flex-row sm:items-end gap-3">
                <div className="flex-1 min-w-0">
                  <div className="mb-1.5 flex flex-wrap items-center gap-2">
                    <Label
                      htmlFor={modelSelectId}
                      variant="admin"
                      className="font-semibold"
                    >
                      {t("modelLabel")}
                    </Label>
                    <Badge
                      variant={savedModel ? "adminMuted" : "adminWarning"}
                      size="sm"
                      className="font-mono"
                    >
                      {savedModel
                        ? t("savedModelBadge", { model: savedModel })
                        : t("savedModelNone")}
                    </Badge>
                    {(effectiveModel !== savedModel || provider !== savedProvider) && (
                      <Badge variant="adminWarning" size="sm">
                        {t("unsavedModelBadge")}
                      </Badge>
                    )}
                  </div>
                  <NativeSelect
                    id={modelSelectId}
                    variant="admin"
                    size="sm"
                    value={isCustomModel ? CUSTOM_MODEL_VALUE : model}
                    disabled={isLoadingModels}
                    onChange={(e) => handleModelSelectChange(e.target.value)}
                  >
                    {models.length === 0 && (
                      <option value="" disabled>
                        {t("modelSelectPlaceholder")}
                      </option>
                    )}
                    {models.map((opt) => (
                      <option key={opt.id} value={opt.id}>
                        {opt.label ? `${opt.label} (${opt.id})` : opt.id}
                      </option>
                    ))}
                    <option value={CUSTOM_MODEL_VALUE}>
                      {t("modelCustomOption")}
                    </option>
                  </NativeSelect>
                </div>

                <Button
                  type="button"
                  variant="adminSecondary"
                  size="sm"
                  disabled={isRefreshingModels || isLoadingModels}
                  onClick={handleRefreshModels}
                  className="shrink-0"
                >
                  <RefreshCw
                    className={cn(
                      "w-3.5 h-3.5",
                      isRefreshingModels && "animate-spin"
                    )}
                  />
                  <span>
                    {isRefreshingModels
                      ? t("refreshingModels")
                      : t("refreshModels")}
                  </span>
                </Button>
              </div>

              {isCustomModel && (
                <FormField
                  label={t("modelCustomLabel")}
                  labelVariant="admin"
                  labelClassName="font-semibold"
                >
                  <Input
                    type="text"
                    variant="admin"
                    size="sm"
                    value={customModel}
                    placeholder={t("modelCustomPlaceholder")}
                    onChange={(e) => {
                      setCustomModel(e.target.value);
                      setSaveFeedback(null);
                    }}
                  />
                </FormField>
              )}

              {/* Cache status metadata */}
              <div className="flex flex-wrap items-center gap-2 text-[0.6875rem] text-slate-400">
                {isLoadingModels && (
                  <span className="inline-flex items-center gap-1.5 text-slate-400">
                    <Loader2 className="w-3 h-3 animate-spin" />
                    {t("modelsLoading")}
                  </span>
                )}
                {!isLoadingModels && modelsSourceLabel && (
                  <Badge
                    variant={
                      modelsSource === "live"
                        ? "adminSuccess"
                        : modelsSource === "cache"
                          ? "adminAccent"
                          : "adminMuted"
                    }
                    size="xs"
                  >
                    {modelsSourceLabel}
                  </Badge>
                )}
                {!isLoadingModels && formattedFetchedAt && (
                  <span className="text-slate-500">
                    {t("modelsFetchedAt", { time: formattedFetchedAt })}
                  </span>
                )}
              </div>

              {modelsWarning && (
                <Alert variant="warning">
                  <AlertDescription>{modelsWarning}</AlertDescription>
                </Alert>
              )}

              {modelsError && (
                <Alert variant="destructive">
                  <AlertDescription>{modelsError}</AlertDescription>
                </Alert>
              )}
            </div>
          )}

          {/* Test & Status Section */}
          <div className="space-y-4 pt-4 border-t border-slate-800/70">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="text-sm font-semibold text-white flex items-center gap-1.5">
                    <Activity className="w-3.5 h-3.5 text-sky-400" />
                    <span>{t("testAndStatusTitle")}</span>
                  </h3>
                  {logSummary?.activeModelStatus === "healthy" ? (
                    <Badge variant="adminSuccess" size="sm">
                      {t("statusHealthy", {
                        time: formatLogDateTime(logSummary.activeModelLastCheckedAt),
                      })}
                    </Badge>
                  ) : logSummary?.activeModelStatus === "failing" ? (
                    <Badge variant="adminDanger" size="sm">
                      {t("statusFailing", {
                        time: formatLogDateTime(logSummary.activeModelLastCheckedAt),
                      })}
                    </Badge>
                  ) : (
                    <Badge variant="adminMuted" size="sm">
                      {t("statusUntested")}
                    </Badge>
                  )}
                </div>
                <p className="text-[0.6875rem] text-slate-400">
                  {t("testAndStatusDesc")}
                </p>
              </div>

              <Button
                type="button"
                variant="adminSecondary"
                size="sm"
                loading={isTesting}
                loadingText={t("testingConnection")}
                disabled={
                  isSaving ||
                  isClearingKey ||
                  (!displayedHasKey && !apiKeyInput.trim())
                }
                onClick={() => handleTestConnection()}
                className="shrink-0"
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>{t("testConnection")}</span>
              </Button>
            </div>

            {testFeedback && (
              <Alert
                variant={testFeedback.variant}
                onClose={() => setTestFeedback(null)}
              >
                <AlertDescription className="space-y-2">
                  <div>{testFeedback.text}</div>
                  {testFeedback.detail && (
                    <div className="font-mono text-[11px] text-slate-200/90">
                      {testFeedback.detail}
                    </div>
                  )}
                  {testFeedback.timedOut &&
                    (testFeedback.lastTimeoutMs ?? DEFAULT_TEST_TIMEOUT_MS) <
                      MAX_TEST_TIMEOUT_MS && (
                      <Button
                        type="button"
                        variant="adminSecondary"
                        size="xs"
                        disabled={isTesting || isSaving || isClearingKey}
                        onClick={() => {
                          const nextTimeoutMs = Math.min(
                            (testFeedback.lastTimeoutMs ?? DEFAULT_TEST_TIMEOUT_MS) * 2,
                            MAX_TEST_TIMEOUT_MS
                          );
                          handleTestConnection(nextTimeoutMs);
                        }}
                      >
                        <Clock className="w-3 h-3" />
                        <span>
                          {t("retryDoubleTimeout", {
                            seconds: Math.round(
                              Math.min(
                                (testFeedback.lastTimeoutMs ??
                                  DEFAULT_TEST_TIMEOUT_MS) * 2,
                                MAX_TEST_TIMEOUT_MS
                              ) / 1000
                            ),
                          })}
                        </span>
                      </Button>
                    )}
                </AlertDescription>
              </Alert>
            )}

            {/* Direct 4-item status timestamps */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {[
                {
                  key: "test-ok",
                  label: t("latestTestSuccess"),
                  entry: logSummary?.latestTestSuccess ?? null,
                  positive: true,
                },
                {
                  key: "test-err",
                  label: t("latestTestError"),
                  entry: logSummary?.latestTestError ?? null,
                  positive: false,
                },
                {
                  key: "tr-ok",
                  label: t("latestTranslationSuccess"),
                  entry: logSummary?.latestTranslationSuccess ?? null,
                  positive: true,
                },
                {
                  key: "tr-err",
                  label: t("latestTranslationError"),
                  entry: logSummary?.latestTranslationError ?? null,
                  positive: false,
                },
              ].map((row) => (
                <div
                  key={row.key}
                  className="rounded-lg border border-slate-800 bg-slate-950/50 px-3 py-2 flex items-start gap-2"
                >
                  {row.positive ? (
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0 mt-0.5" />
                  ) : (
                    <XCircle className="w-3.5 h-3.5 text-rose-400 shrink-0 mt-0.5" />
                  )}
                  <div className="min-w-0">
                    <div className="text-[11px] font-medium text-slate-400">
                      {row.label}
                    </div>
                    <div className="font-mono text-[11px] text-slate-200 truncate">
                      {row.entry
                        ? `${row.entry.model} - ${formatLogDateTime(row.entry.timestamp)}`
                        : "—"}
                    </div>
                  </div>
                </div>
              ))}
            </div>

            {/* Bounded recent activity log */}
            <div className="space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-medium text-slate-300">
                  {t("activityLogTitle")}
                </span>
                <div className="flex items-center gap-2">
                  {logs.length > DEFAULT_LOG_PREVIEW_COUNT && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="xs"
                      onClick={() => setShowAllLogs((prev) => !prev)}
                      className="text-sky-400 hover:text-sky-300"
                    >
                      {showAllLogs
                        ? t("activityLogShowLess")
                        : t("activityLogShowAll", { count: logsTotalCount })}
                    </Button>
                  )}
                  {logs.length > 0 && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="xs"
                      loading={isClearingLogs}
                      onClick={handleClearLogs}
                      className="text-slate-400 hover:text-rose-400"
                    >
                      <Trash2 className="w-3 h-3" />
                      <span>{t("clearLog")}</span>
                    </Button>
                  )}
                </div>
              </div>

              {logs.length === 0 ? (
                <p className="text-[0.6875rem] text-slate-500 rounded-lg border border-slate-800/70 bg-slate-950/30 px-3 py-2.5">
                  {t("activityLogEmpty")}
                </p>
              ) : (
                <div className="max-h-64 overflow-y-auto rounded-lg border border-slate-800 bg-slate-950/50 divide-y divide-slate-800/70">
                  {(showAllLogs
                    ? logs
                    : logs.slice(0, DEFAULT_LOG_PREVIEW_COUNT)
                  ).map((item) => (
                    <div
                      key={item.id}
                      className="px-3 py-2 text-[11px] space-y-1"
                    >
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-slate-400">
                          {formatLogDateTime(item.timestamp)}
                        </span>
                        <Badge variant="adminMuted" size="sm">
                          {item.type === "test"
                            ? t("activityLogTypeTest")
                            : t("activityLogTypeTranslation")}
                        </Badge>
                        <Badge
                          variant={item.success ? "adminSuccess" : "adminDanger"}
                          size="sm"
                        >
                          {item.success
                            ? `OK${item.httpStatus ? ` (${item.httpStatus})` : ""}`
                            : `Error${item.httpStatus ? ` (${item.httpStatus})` : ""}`}
                        </Badge>
                        <span className="font-mono text-slate-200">
                          {item.provider} / {item.model}
                        </span>
                        {typeof item.durationMs === "number" && (
                          <span className="font-mono text-slate-500 ml-auto">
                            {item.durationMs} ms
                          </span>
                        )}
                      </div>
                      {item.error && (
                        <p className="text-rose-300/90 font-mono text-[10px] break-words line-clamp-2">
                          {item.error}
                        </p>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {saveFeedback && (
            <Alert
              variant={saveFeedback.variant}
              onClose={() => setSaveFeedback(null)}
            >
              <AlertDescription>{saveFeedback.text}</AlertDescription>
            </Alert>
          )}

          {/* Action Footer */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-4 border-t border-slate-800/70">
            <p className="text-[0.6875rem] text-slate-500">
              {t("enableHelp")}
            </p>

            <div className="flex items-center justify-end gap-2 shrink-0">
              <Button
                type="button"
                variant="adminPrimary"
                size="sm"
                loading={isSaving}
                loadingText={t("savingSettings")}
                disabled={isTesting || isClearingKey}
                onClick={handleSaveSettings}
              >
                <Save className="w-3.5 h-3.5" />
                <span>{t("saveSettings")}</span>
              </Button>
            </div>
          </div>
        </div>
      )}
    </Card>
  );
}
