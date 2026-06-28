import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { NextRequest } from "next/server";
import { encode } from "next-auth/jwt";
import { prisma } from "@cms/db";
import {
  AI_MODEL_CACHE_TTL_MS,
  AI_MODELS_CACHE_SETTING_KEY,
  AI_TRANSLATION_LOGS_MAX_ENTRIES,
  AI_TRANSLATION_LOGS_SETTING_KEY,
  AI_TRANSLATION_SETTING_KEY,
  AnthropicTranslationAdapter,
  DEFAULT_AI_REQUEST_TIMEOUT_MS,
  DeepLTranslationAdapter,
  FALLBACK_MODELS_BY_PROVIDER,
  GeminiTranslationAdapter,
  MAX_AI_REQUEST_TIMEOUT_MS,
  MIN_AI_REQUEST_TIMEOUT_MS,
  OpenAiTranslationAdapter,
  appendAiTranslationLog,
  buildBatchTranslationPrompts,
  buildTranslationPrompts,
  clearAiTranslationLogs,
  decryptSecret,
  encryptSecret,
  fetchProviderModels,
  getAiProviderModels,
  getAiTranslationAdminSettings,
  getAiTranslationLogs,
  getAiTranslationPublicSettings,
  isTranslationFieldContext,
  localizeInternalLinksInHtml,
  maskApiKey,
  parseBatchTranslations,
  parseTranslationCandidates,
  postProcessTranslationCandidates,
  resolveAiTranslationRuntimeConfig,
  resolveTimeoutMs,
  saveAiTranslationSettings,
  translateBatch,
  translateText,
} from "../index";
import {
  handleCmsApiRoute,
  handleTranslate,
  handleTranslateBatch,
} from "@cms/server/api-handlers";

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

function setupMockSettingsStore(initial?: Record<string, string>) {
  const origFindUnique = prisma.setting.findUnique;
  const origUpsert = prisma.setting.upsert;
  const store = new Map<string, string>(Object.entries(initial ?? {}));

  (prisma.setting.findUnique as unknown as (args: unknown) => Promise<unknown>) =
    async (args: unknown) => {
      const { where } = args as { where: { setting_key: string } };
      const value = store.get(where.setting_key);
      if (value === undefined) {
        return null;
      }
      return {
        setting_key: where.setting_key,
        setting_value: value,
      };
    };

  (prisma.setting.upsert as unknown as (args: unknown) => Promise<unknown>) =
    async (args: unknown) => {
      const { where, update, create } = args as {
        where: { setting_key: string };
        update: { setting_value: string };
        create: { setting_key: string; setting_value: string };
      };
      const value = store.has(where.setting_key)
        ? update.setting_value
        : create.setting_value;
      store.set(where.setting_key, value);
      return {
        setting_key: where.setting_key,
        setting_value: value,
      };
    };

  return {
    store,
    restore: () => {
      prisma.setting.findUnique = origFindUnique;
      prisma.setting.upsert = origUpsert;
    },
  };
}

async function createAuthRequest(
  url: string,
  method: string,
  role: string,
  body?: unknown
): Promise<NextRequest> {
  const secret =
    process.env.NEXTAUTH_SECRET || "development-secret-change-in-production";
  const token = await encode({
    token: {
      role: role as "SUPERADMIN" | "ADMIN" | "EDITOR",
      email: `${role.toLowerCase()}@test.com`,
    },
    secret,
  });

  return new NextRequest(url, {
    method,
    headers: {
      "Content-Type": "application/json",
      cookie: `next-auth.session-token=${token}`,
    },
    ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
  });
}

describe("AI Translation Backend", () => {
  describe("crypto helpers", () => {
    it("encrypts and decrypts secrets using versioned AES-256-GCM payload", () => {
      const secret = "sk-test-super-secret-value-123456";
      const encrypted = encryptSecret(secret);
      const parts = encrypted.split(":");

      assert.strictEqual(parts[0], "v1");
      assert.strictEqual(parts.length, 4);
      assert.notStrictEqual(encrypted, secret);
      assert.strictEqual(decryptSecret(encrypted), secret);
    });

    it("produces different ciphertexts for the same plaintext due to random IV", () => {
      const secret = "AIzaSyExampleKeyValue";
      const first = encryptSecret(secret);
      const second = encryptSecret(secret);

      assert.notStrictEqual(first, second);
      assert.strictEqual(decryptSecret(first), secret);
      assert.strictEqual(decryptSecret(second), secret);
    });

    it("throws on tampered ciphertext or invalid format", () => {
      const encrypted = encryptSecret("my-secret-api-key");
      const parts = encrypted.split(":");
      const rawCipher = Buffer.from(parts[3], "base64");
      rawCipher[0] = rawCipher[0] ^ 0xff;
      parts[3] = rawCipher.toString("base64");

      assert.throws(() => decryptSecret(parts.join(":")));
      assert.throws(() => decryptSecret("plain-text-not-encrypted"));
      assert.throws(() => decryptSecret("v1:short:tag:cipher"));
    });

    it("masks API keys safely for UI display", () => {
      assert.strictEqual(maskApiKey("sk-1234567890abcdef"), "sk-1••••cdef");
      assert.strictEqual(maskApiKey("  abcd1234efgh  "), "abcd••••efgh");
      assert.strictEqual(maskApiKey("shortkey"), "••••");
      assert.strictEqual(maskApiKey(""), "••••");
    });
  });

  describe("prompt-utils", () => {
    it("builds prompts for plain and richtext formats covering all 6 languages", () => {
      const plain = buildTranslationPrompts({
        text: "Välkommen till stugan!",
        sourceLang: "sv",
        targetLang: "fi",
        format: "plain",
        variantCount: 1,
      });
      assert.ok(plain.systemPrompt.includes("Swedish"));
      assert.ok(plain.systemPrompt.includes("Finnish"));
      assert.ok(plain.systemPrompt.includes("exactly 1 candidate"));

      const rich = buildTranslationPrompts({
        text: '<p>Läs mer om <a href="/sv/stuga" data-cms-link-type="page" data-page-id="1002" data-page-locale="sv">stugan</a>.</p>',
        sourceLang: "sv",
        targetLang: "da",
        format: "richtext",
        variantCount: 3,
      });
      assert.ok(rich.systemPrompt.includes("Danish"));
      assert.ok(rich.systemPrompt.includes("data-cms-link-type"));
      assert.ok(rich.systemPrompt.includes("data-page-id"));
      assert.ok(rich.systemPrompt.includes("data-page-locale"));
      assert.ok(rich.systemPrompt.includes("Do NOT invent, add, or remove <a> links"));
      assert.ok(rich.systemPrompt.includes("DO translate the visible link text"));
      assert.ok(rich.systemPrompt.includes("between 1 and 3 genuinely distinct"));
      assert.ok(rich.systemPrompt.includes("ONLY 1 or 2 candidates"));
    });

    it("parses JSON candidates, strips markdown fences, deduplicates, and caps count", () => {
      const fenced = [
        "```json",
        JSON.stringify({
          candidates: [
            { style: "natural", text: "Welcome to our cabin!" },
            { style: "inviting", text: "  welcome   to our cabin! " },
            { translation: "Step inside our cozy cabin!" },
            "Enjoy a relaxing cabin stay!",
            "Extra fourth option",
          ],
        }),
        "```",
      ].join("\n");

      const three = parseTranslationCandidates(fenced, "plain", 3);
      assert.strictEqual(three.length, 3);
      assert.strictEqual(three[0].text, "Welcome to our cabin!");
      assert.strictEqual(three[1].text, "Step inside our cozy cabin!");
      assert.strictEqual(three[2].text, "Enjoy a relaxing cabin stay!");

      const one = parseTranslationCandidates(fenced, "plain", 1);
      assert.strictEqual(one.length, 1);
    });

    it("falls back safely to a single candidate without fabricating a style on invalid JSON", () => {
      const result = parseTranslationCandidates(
        "Välkommen till vår mysiga stuga!",
        "plain",
        3
      );
      assert.deepStrictEqual(result, [
        { text: "Välkommen till vår mysiga stuga!" },
      ]);
    });

    it("preserves honest AI style/label values and omits missing or placeholder labels", () => {
      const payload = JSON.stringify({
        candidates: [
          { style: "inviting", text: "Warm welcome!" },
          { label: "formal", text: "We bid you welcome." },
          { style: "none", text: "Hello there!" },
          { text: "Welcome!" },
        ],
      });

      const candidates = parseTranslationCandidates(payload, "plain", 3);
      assert.deepStrictEqual(candidates, [
        { text: "Warm welcome!", style: "inviting" },
        { text: "We bid you welcome.", style: "formal" },
        { text: "Hello there!" },
      ]);
    });

    it("sanitizes richtext candidates while preserving internal CMS link attributes", () => {
      const payload = JSON.stringify({
        candidates: [
          {
            style: "natural",
            text: '<p onclick="evil()">Read <a href="/sv/stuga" data-cms-link-type="page" data-page-id="1002" data-page-locale="sv" target="_blank" rel="noopener">more</a><script>alert(1)</script><img src=x onerror="alert(2)"><a href="javascript:alert(3)">bad</a></p>',
          },
        ],
      });

      const candidates = parseTranslationCandidates(payload, "richtext", 3);
      assert.strictEqual(candidates.length, 1);
      const html = candidates[0].text;
      assert.ok(html.includes('data-cms-link-type="page"'));
      assert.ok(html.includes('data-page-id="1002"'));
      assert.ok(html.includes('data-page-locale="sv"'));
      assert.ok(!html.includes("<script"));
      assert.ok(!html.includes("onerror"));
      assert.ok(!html.includes("onclick"));
      assert.ok(!html.includes("javascript:"));
    });
  });

  describe("provider adapters", () => {
    it("Gemini adapter uses x-goog-api-key header (never query param) and parses JSON candidates", async () => {
      let capturedUrl = "";
      let capturedHeaders: Record<string, string> = {};
      let capturedBody: Record<string, unknown> = {};

      const mockFetch: typeof fetch = async (input, init) => {
        capturedUrl = String(input);
        capturedHeaders = init?.headers as Record<string, string>;
        capturedBody = JSON.parse(String(init?.body));
        return jsonResponse({
          candidates: [
            {
              content: {
                parts: [
                  {
                    text: JSON.stringify({
                      candidates: [
                        { style: "natural", text: "Välkommen!" },
                        { style: "inviting", text: "Varmt välkommen!" },
                        { style: "concise", text: "Välkommen hit" },
                      ],
                    }),
                  },
                ],
              },
            },
          ],
        });
      };

      const adapter = new GeminiTranslationAdapter();
      const res = await adapter.translate(
        {
          text: "Welcome!",
          sourceLang: "en",
          targetLang: "sv",
          format: "plain",
          variantCount: 3,
        },
        { apiKey: "AIzaSecretKey12345", model: "gemini-2.5-flash", fetchFn: mockFetch }
      );

      assert.strictEqual(res.success, true);
      assert.strictEqual(res.provider, "gemini");
      assert.strictEqual(res.model, "gemini-2.5-flash");
      assert.strictEqual(res.candidates.length, 3);
      assert.strictEqual(
        capturedUrl,
        "https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent"
      );
      assert.ok(!capturedUrl.includes("key="));
      assert.strictEqual(capturedHeaders["x-goog-api-key"], "AIzaSecretKey12345");
      assert.strictEqual(
        (capturedBody.generationConfig as Record<string, unknown>).responseMimeType,
        "application/json"
      );
    });

    it("OpenAI adapter sends Bearer token and json_object response format", async () => {
      let capturedUrl = "";
      let capturedHeaders: Record<string, string> = {};
      let capturedBody: Record<string, unknown> = {};

      const mockFetch: typeof fetch = async (input, init) => {
        capturedUrl = String(input);
        capturedHeaders = init?.headers as Record<string, string>;
        capturedBody = JSON.parse(String(init?.body));
        return jsonResponse({
          choices: [
            {
              message: {
                content: JSON.stringify({
                  candidates: [{ style: "natural", text: "Willkommen!" }],
                }),
              },
            },
          ],
        });
      };

      const adapter = new OpenAiTranslationAdapter();
      const res = await adapter.translate(
        {
          text: "Welcome!",
          sourceLang: "en",
          targetLang: "de",
          format: "plain",
          variantCount: 1,
        },
        { apiKey: "sk-openai-secret-999", model: "gpt-4.1-mini", fetchFn: mockFetch }
      );

      assert.strictEqual(res.success, true);
      assert.strictEqual(res.provider, "openai");
      assert.strictEqual(res.translatedText, "Willkommen!");
      assert.strictEqual(capturedUrl, "https://api.openai.com/v1/chat/completions");
      assert.strictEqual(capturedHeaders.Authorization, "Bearer sk-openai-secret-999");
      assert.deepStrictEqual(capturedBody.response_format, { type: "json_object" });
    });

    it("Anthropic adapter sends x-api-key and anthropic-version headers", async () => {
      let capturedHeaders: Record<string, string> = {};

      const mockFetch: typeof fetch = async (_input, init) => {
        capturedHeaders = init?.headers as Record<string, string>;
        return jsonResponse({
          content: [
            {
              type: "text",
              text: JSON.stringify({
                candidates: [{ style: "natural", text: "Velkommen!" }],
              }),
            },
          ],
        });
      };

      const adapter = new AnthropicTranslationAdapter();
      const res = await adapter.translate(
        {
          text: "Welcome!",
          sourceLang: "en",
          targetLang: "no",
          format: "plain",
          variantCount: 1,
        },
        {
          apiKey: "sk-ant-secret-888",
          model: "claude-test-model",
          fetchFn: mockFetch,
        }
      );

      assert.strictEqual(res.success, true);
      assert.strictEqual(res.provider, "anthropic");
      assert.strictEqual(res.translatedText, "Velkommen!");
      assert.strictEqual(capturedHeaders["x-api-key"], "sk-ant-secret-888");
      assert.strictEqual(capturedHeaders["anthropic-version"], "2023-06-01");
    });

    it("DeepL adapter picks free vs pro host, maps langs, sanitizes HTML, and returns 1 candidate", async () => {
      const calls: Array<{ url: string; body: Record<string, unknown>; auth: string }> = [];

      const mockFetch: typeof fetch = async (input, init) => {
        const headers = init?.headers as Record<string, string>;
        calls.push({
          url: String(input),
          body: JSON.parse(String(init?.body)),
          auth: headers.Authorization,
        });
        return jsonResponse({
          translations: [
            {
              text: '<p>Hello <a href="/en" data-cms-link-type="page" data-page-id="10" data-page-locale="en">here</a><script>bad()</script></p>',
            },
          ],
        });
      };

      const adapter = new DeepLTranslationAdapter();
      const freeRes = await adapter.translate(
        {
          text: "<p>Hej</p>",
          sourceLang: "sv",
          targetLang: "en",
          format: "richtext",
          variantCount: 3,
        },
        { apiKey: "deepl-free-key:fx", model: "quality_optimized", fetchFn: mockFetch }
      );

      assert.strictEqual(freeRes.success, true);
      assert.strictEqual(freeRes.candidates.length, 1);
      assert.strictEqual(freeRes.candidates[0].style, "deepl");
      assert.ok(!freeRes.translatedText.includes("<script"));
      assert.ok(freeRes.translatedText.includes('data-page-id="10"'));
      assert.strictEqual(calls[0].url, "https://api-free.deepl.com/v2/translate");
      assert.strictEqual(calls[0].auth, "DeepL-Auth-Key deepl-free-key:fx");
      assert.strictEqual(calls[0].body.source_lang, "SV");
      assert.strictEqual(calls[0].body.target_lang, "EN-GB");
      assert.strictEqual(calls[0].body.tag_handling, "html");
      assert.strictEqual(calls[0].body.model_type, "quality_optimized");

      await adapter.translate(
        { text: "Hei", sourceLang: "no", targetLang: "sv", format: "plain" },
        { apiKey: "deepl-pro-key", model: "latency_optimized", fetchFn: mockFetch }
      );
      assert.strictEqual(calls[1].url, "https://api.deepl.com/v2/translate");
      assert.strictEqual(calls[1].body.source_lang, "NB");
      assert.strictEqual(calls[1].body.model_type, "latency_optimized");
    });

    it("redacts API keys from upstream HTTP errors", async () => {
      const secret = "AIzaVerySensitiveKey";
      const mockFetch: typeof fetch = async () =>
        new Response(`Invalid key: ${secret}`, { status: 401 });

      const adapter = new GeminiTranslationAdapter();
      const res = await adapter.translate(
        { text: "Hello", sourceLang: "en", targetLang: "sv" },
        { apiKey: secret, fetchFn: mockFetch }
      );

      assert.strictEqual(res.success, false);
      assert.ok(res.error?.includes("401"));
      assert.ok(!res.error?.includes(secret));
      assert.ok(res.error?.includes("[REDACTED]"));
    });
  });

  describe("models discovery and 24h cache", () => {
    it("filters and sorts Gemini, OpenAI, Anthropic, and DeepL models", async () => {
      const geminiModels = await fetchProviderModels(
        "gemini",
        "gem-key",
        async () =>
          jsonResponse({
            models: [
              {
                name: "models/text-embedding-004",
                supportedGenerationMethods: ["embedContent"],
              },
              {
                name: "models/gemini-2.5-flash",
                displayName: "Gemini 2.5 Flash",
                supportedGenerationMethods: ["generateContent"],
              },
              {
                name: "models/gemini-2.5-pro",
                displayName: "Gemini 2.5 Pro",
                supportedGenerationMethods: ["generateContent"],
              },
              {
                name: "models/gemini-3.1-flash-image",
                displayName: "Nano Banana 2",
                supportedGenerationMethods: ["generateContent"],
              },
              {
                name: "models/gemini-nano-banana-3",
                displayName: "Nano Banana 3",
                supportedGenerationMethods: ["generateContent"],
              },
              {
                name: "models/nano-banana-pro-preview",
                displayName: "Nano Banana Pro",
                supportedGenerationMethods: ["generateContent"],
              },
              {
                name: "models/lyria-4",
                displayName: "Lyria 4",
                supportedGenerationMethods: ["generateContent"],
              },
              {
                name: "models/gemini-3.5-transcribe",
                displayName: "Gemini 3.5 Transcribe",
                supportedGenerationMethods: ["generateContent"],
              },
              {
                name: "models/gemini-omni-1.2-flash",
                displayName: "Gemini Omni 1.2 Flash",
                supportedGenerationMethods: ["generateContent"],
              },
              {
                name: "models/gemini-3.1-pro-preview-customtools",
                displayName: "Gemini 3.1 Pro Preview Custom Tools",
                supportedGenerationMethods: ["generateContent"],
              },
              {
                name: "models/gemini-decision-2",
                displayName: "Gemini Decision 2",
                supportedGenerationMethods: ["generateContent"],
              },
              {
                name: "models/antigravity-preview-05-2026",
                displayName: "Antigravity Agent Preview",
                supportedGenerationMethods: ["generateContent"],
              },
              {
                name: "models/gemini-3.5-flash-lite",
                displayName: "Gemini 3.5 Flash-Lite",
                supportedGenerationMethods: ["generateContent"],
              },
              {
                name: "models/gemini-3.8-flash",
                displayName: "Gemini 3.8 Flash",
                supportedGenerationMethods: ["generateContent"],
              },
              {
                name: "models/gemini-flash-lite-latest",
                displayName: "Gemini Flash-Lite Latest",
                supportedGenerationMethods: ["generateContent"],
              },
              {
                name: "models/gemini-flash-latest",
                displayName: "Gemini Flash Latest",
                supportedGenerationMethods: ["generateContent"],
              },
            ],
          })
      );
      assert.deepStrictEqual(
        geminiModels.map((m) => m.id),
        [
          "gemini-flash-lite-latest",
          "gemini-flash-latest",
          "gemini-3.8-flash",
          "gemini-3.5-flash-lite",
        ]
      );

      const openaiModels = await fetchProviderModels(
        "openai",
        "sk-test",
        async () =>
          jsonResponse({
            data: [
              { id: "gpt-4o-realtime-preview", created: 900 },
              { id: "text-embedding-3-large", created: 800 },
              { id: "gpt-4.1-mini", created: 700 },
              { id: "gpt-4.1", created: 750 },
              { id: "dall-e-3", created: 950 },
            ],
          })
      );
      assert.deepStrictEqual(
        openaiModels.map((m) => m.id),
        ["gpt-4.1", "gpt-4.1-mini"]
      );

      const anthropicModels = await fetchProviderModels(
        "anthropic",
        "ant-key",
        async () =>
          jsonResponse({
            data: [
              {
                id: "claude-3-5-haiku-latest",
                display_name: "Claude 3.5 Haiku",
                created_at: "2024-10-22T00:00:00Z",
              },
              {
                id: "claude-haiku-4-5-20251001",
                display_name: "Claude Haiku 4.5",
                created_at: "2025-10-01T00:00:00Z",
              },
            ],
          })
      );
      assert.deepStrictEqual(
        anthropicModels.map((m) => m.id),
        ["claude-haiku-4-5-20251001", "claude-3-5-haiku-latest"]
      );

      const deeplModels = await fetchProviderModels("deepl", "unused");
      assert.deepStrictEqual(deeplModels, FALLBACK_MODELS_BY_PROVIDER.deepl);

      // Ensure zero hardcoded numbered versions remain in fallback model lists
      assert.deepStrictEqual(
        FALLBACK_MODELS_BY_PROVIDER.gemini.map((m) => m.id),
        ["gemini-flash-lite-latest", "gemini-flash-latest", "gemini-pro-latest"]
      );
      assert.deepStrictEqual(FALLBACK_MODELS_BY_PROVIDER.openai, []);
      assert.deepStrictEqual(FALLBACK_MODELS_BY_PROVIDER.anthropic, []);
    });

    it("returns a clear error when OpenAI or Anthropic is called without a selected model", async () => {
      const openaiRes = await new OpenAiTranslationAdapter().translate(
        { text: "Hello", sourceLang: "en", targetLang: "sv" },
        { apiKey: "sk-test", model: "" }
      );
      assert.strictEqual(openaiRes.success, false);
      assert.ok(openaiRes.error?.includes("No OpenAI model selected"));

      const anthropicRes = await new AnthropicTranslationAdapter().translate(
        { text: "Hello", sourceLang: "en", targetLang: "sv" },
        { apiKey: "ant-test", model: "" }
      );
      assert.strictEqual(anthropicRes.success, false);
      assert.ok(anthropicRes.error?.includes("No Anthropic model selected"));
    });

    it("keeps persistent cache until manual forceRefresh, avoids auto-fetching when uncached, and skips cache write for override keys", async () => {
      const freshTimestamp = new Date(Date.now() - 60_000).toISOString();
      const olderTimestamp = new Date(
        Date.now() - AI_MODEL_CACHE_TTL_MS * 10
      ).toISOString();

      const mock = setupMockSettingsStore({
        [AI_TRANSLATION_SETTING_KEY]: JSON.stringify({
          enabled: true,
          provider: "openai",
          model: "gpt-4.1-mini",
          variantCount: 3,
          encryptedApiKey: encryptSecret("sk-saved-openai-key"),
        }),
        [AI_MODELS_CACHE_SETTING_KEY]: JSON.stringify({
          openai: {
            models: [{ id: "gpt-4.1-mini", label: "gpt-4.1-mini" }],
            fetchedAt: freshTimestamp,
          },
        }),
      });

      try {
        let fetchCount = 0;
        const mockFetch: typeof fetch = async () => {
          fetchCount++;
          return jsonResponse({
            data: [{ id: "gpt-4.1", created: 1000 }],
          });
        };

        // 1. Fresh cache hit
        const cached = await getAiProviderModels({
          provider: "openai",
          fetchFn: mockFetch,
        });
        assert.strictEqual(cached.source, "cache");
        assert.strictEqual(fetchCount, 0);

        // 2. Override key fetches live without poisoning cache
        const overrideRes = await getAiProviderModels({
          provider: "openai",
          overrideApiKey: "sk-temp-override",
          fetchFn: mockFetch,
        });
        assert.strictEqual(overrideRes.source, "live");
        assert.strictEqual(fetchCount, 1);
        const cacheAfterOverride = JSON.parse(
          mock.store.get(AI_MODELS_CACHE_SETTING_KEY) || "{}"
        );
        assert.strictEqual(cacheAfterOverride.openai.models[0].id, "gpt-4.1-mini");

        // 3. Even an older cached list remains cached until admin clicks Refresh models manually
        mock.store.set(
          AI_MODELS_CACHE_SETTING_KEY,
          JSON.stringify({
            openai: {
              models: [{ id: "gpt-4o-mini", label: "gpt-4o-mini" }],
              fetchedAt: olderTimestamp,
            },
          })
        );
        const stillCached = await getAiProviderModels({
          provider: "openai",
          fetchFn: mockFetch,
        });
        assert.strictEqual(stillCached.source, "cache");
        assert.strictEqual(stillCached.models[0].id, "gpt-4o-mini");
        assert.strictEqual(fetchCount, 1);

        // 4. Empty cache with !forceRefresh does NOT auto-fetch upstream
        mock.store.delete(AI_MODELS_CACHE_SETTING_KEY);
        const uncached = await getAiProviderModels({
          provider: "openai",
          fetchFn: mockFetch,
        });
        assert.strictEqual(uncached.source, "fallback");
        assert.strictEqual(fetchCount, 1);

        // 5. forceRefresh fetches live and updates DB cache
        const forced = await getAiProviderModels({
          provider: "openai",
          forceRefresh: true,
          fetchFn: mockFetch,
        });
        assert.strictEqual(forced.source, "live");
        assert.strictEqual(fetchCount, 2);
      } finally {
        mock.restore();
      }
    });
  });

  describe("config and API handlers", () => {
    it("encrypts saved API keys, hides them from public settings, and clears on provider switch", async () => {
      const mock = setupMockSettingsStore();
      const origOpenAiEnv = process.env.OPENAI_API_KEY;
      delete process.env.OPENAI_API_KEY;

      try {
        const saved = await saveAiTranslationSettings({
          enabled: true,
          provider: "gemini",
          model: "gemini-2.5-flash",
          variantCount: 3,
          apiKey: "AIzaMySavedSecret9876",
        });

        assert.strictEqual(saved.enabled, true);
        assert.strictEqual(saved.configured, true);
        assert.strictEqual(saved.keySource, "admin");
        assert.strictEqual(saved.maskedApiKey, "AIza••••9876");

        const rawStored = mock.store.get(AI_TRANSLATION_SETTING_KEY) || "";
        assert.ok(!rawStored.includes("AIzaMySavedSecret9876"));

        const pub = await getAiTranslationPublicSettings();
        assert.strictEqual("encryptedApiKey" in pub, false);
        assert.strictEqual("maskedApiKey" in pub, false);
        assert.strictEqual(pub.configured, true);

        // Switching provider without a new key clears the previous provider key.
        const switched = await saveAiTranslationSettings({
          provider: "openai",
        });
        assert.strictEqual(switched.provider, "openai");
        assert.strictEqual(switched.configured, false);
        assert.strictEqual(switched.keySource, "none");

        const adminAfter = await getAiTranslationAdminSettings();
        assert.strictEqual(adminAfter.hasApiKey, false);

        // Corrupted ciphertext fails safely without throwing.
        mock.store.set(
          AI_TRANSLATION_SETTING_KEY,
          JSON.stringify({
            enabled: true,
            provider: "openai",
            model: "gpt-4.1-mini",
            variantCount: 1,
            encryptedApiKey: "v1:corrupt:payload:data",
          })
        );
        const resolvedCorrupt = await resolveAiTranslationRuntimeConfig();
        assert.strictEqual(resolvedCorrupt.apiKey, undefined);
        assert.strictEqual(resolvedCorrupt.keySource, "none");
      } finally {
        if (origOpenAiEnv !== undefined) {
          process.env.OPENAI_API_KEY = origOpenAiEnv;
        }
        mock.restore();
      }
    });

    it("translateText short-circuits identical languages and never falls back across providers", async () => {
      const same = await translateText({
        text: "Hej",
        sourceLang: "sv",
        targetLang: "sv",
      });
      assert.strictEqual(same.success, true);
      assert.strictEqual(same.translatedText, "Hej");

      const mock = setupMockSettingsStore({
        [AI_TRANSLATION_SETTING_KEY]: JSON.stringify({
          enabled: false,
          provider: "gemini",
          model: "gemini-2.5-flash",
          variantCount: 3,
        }),
      });
      try {
        const disabled = await translateText({
          text: "Hello",
          sourceLang: "en",
          targetLang: "sv",
        });
        assert.strictEqual(disabled.success, false);
        assert.ok(disabled.error?.toLowerCase().includes("disabled"));
      } finally {
        mock.restore();
      }
    });

    it("handleTranslate enforces auth (401/403) and validates request body (400)", async () => {
      const unauthReq = new NextRequest("http://localhost:3000/api/cms/translate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          text: "Hello",
          sourceLang: "en",
          targetLang: "sv",
        }),
      });
      const unauthRes = await handleTranslate(unauthReq);
      assert.strictEqual(unauthRes.status, 401);

      const viewerReq = await createAuthRequest(
        "http://localhost:3000/api/cms/translate",
        "POST",
        "VIEWER",
        { text: "Hello", sourceLang: "en", targetLang: "sv" }
      );
      const viewerRes = await handleTranslate(viewerReq);
      assert.strictEqual(viewerRes.status, 403);

      const emptyReq = await createAuthRequest(
        "http://localhost:3000/api/cms/translate",
        "POST",
        "EDITOR",
        { text: "   ", sourceLang: "en", targetLang: "sv" }
      );
      assert.strictEqual((await handleTranslate(emptyReq)).status, 400);

      const badLocaleReq = await createAuthRequest(
        "http://localhost:3000/api/cms/translate",
        "POST",
        "EDITOR",
        { text: "Hello", sourceLang: "xx", targetLang: "sv" }
      );
      assert.strictEqual((await handleTranslate(badLocaleReq)).status, 400);

      const oversizedReq = await createAuthRequest(
        "http://localhost:3000/api/cms/translate",
        "POST",
        "EDITOR",
        { text: "a".repeat(20001), sourceLang: "en", targetLang: "sv" }
      );
      assert.strictEqual((await handleTranslate(oversizedReq)).status, 400);

      // AI settings endpoint must forbid EDITOR
      const editorSettingsReq = await createAuthRequest(
        "http://localhost:3000/api/cms/ai/settings",
        "GET",
        "EDITOR"
      );
      const editorSettingsRes = await handleCmsApiRoute(editorSettingsReq, {
        slug: ["ai", "settings"],
      });
      assert.strictEqual(editorSettingsRes.status, 403);
    });
  });

  describe("timeout handling and persistent activity logs", () => {
    it("clamps timeoutMs safely and marks timedOut on AbortError/TimeoutError", async () => {
      assert.strictEqual(resolveTimeoutMs(undefined), DEFAULT_AI_REQUEST_TIMEOUT_MS);
      assert.strictEqual(resolveTimeoutMs(100), MIN_AI_REQUEST_TIMEOUT_MS);
      assert.strictEqual(resolveTimeoutMs(999999), MAX_AI_REQUEST_TIMEOUT_MS);
      assert.strictEqual(resolveTimeoutMs(70000), 70000);

      const timeoutFetch: typeof fetch = async () => {
        const err = new Error("The operation was aborted due to timeout");
        err.name = "TimeoutError";
        throw err;
      };

      const res = await new GeminiTranslationAdapter().translate(
        { text: "Hello", sourceLang: "en", targetLang: "sv" },
        { apiKey: "gem-key", model: "gemini-flash-latest", timeoutMs: 70000, fetchFn: timeoutFetch }
      );
      assert.strictEqual(res.success, false);
      assert.strictEqual(res.timedOut, true);
      assert.ok(res.error?.toLowerCase().includes("timeout"));
    });

    it("persists and clamps requestTimeoutMs in admin settings and runtime config", async () => {
      const mock = setupMockSettingsStore();
      try {
        const saved = await saveAiTranslationSettings({
          enabled: true,
          provider: "gemini",
          model: "gemini-flash-lite-latest",
          requestTimeoutMs: 60000,
        });
        assert.strictEqual(saved.requestTimeoutMs, 60000);

        const adminSettings = await getAiTranslationAdminSettings();
        assert.strictEqual(adminSettings.requestTimeoutMs, 60000);

        const runtime = await resolveAiTranslationRuntimeConfig();
        assert.strictEqual(runtime.requestTimeoutMs, 60000);

        const clamped = await saveAiTranslationSettings({
          requestTimeoutMs: 999999,
        });
        assert.strictEqual(clamped.requestTimeoutMs, MAX_AI_REQUEST_TIMEOUT_MS);

        const pub = await getAiTranslationPublicSettings();
        assert.strictEqual("requestTimeoutMs" in pub, false);
      } finally {
        mock.restore();
      }
    });

    it("caps AI logs at 150 entries, computes summary timestamps, and clears logs", async () => {
      const mock = setupMockSettingsStore();
      try {
        // Seed 152 entries via appendAiTranslationLog
        for (let i = 0; i < AI_TRANSLATION_LOGS_MAX_ENTRIES + 2; i++) {
          await appendAiTranslationLog({
            type: i % 2 === 0 ? "test" : "translation",
            success: i !== 150,
            provider: "gemini",
            model: "gemini-flash-lite-latest",
            httpStatus: i === 150 ? 504 : 200,
            durationMs: 120 + i,
            timestamp: new Date(1700000000000 + i * 1000).toISOString(),
            ...(i === 150 ? { error: "The operation was aborted due to timeout" } : {}),
          });
        }

        const storedRaw = mock.store.get(AI_TRANSLATION_LOGS_SETTING_KEY) || "[]";
        const storedParsed = JSON.parse(storedRaw) as unknown[];
        assert.strictEqual(storedParsed.length, AI_TRANSLATION_LOGS_MAX_ENTRIES);

        const result = await getAiTranslationLogs({
          activeProvider: "gemini",
          activeModel: "gemini-flash-lite-latest",
        });
        assert.strictEqual(result.totalCount, AI_TRANSLATION_LOGS_MAX_ENTRIES);
        assert.strictEqual(result.summary.activeModelStatus, "healthy");
        assert.ok(result.summary.latestTestSuccess);
        assert.ok(result.summary.latestTestError);
        assert.ok(result.summary.latestTranslationSuccess);
        assert.strictEqual(result.summary.latestTestError?.httpStatus, 504);

        const untested = await getAiTranslationLogs({
          activeProvider: "openai",
          activeModel: "other-model",
        });
        assert.strictEqual(untested.summary.activeModelStatus, "untested");

        await clearAiTranslationLogs();
        const cleared = await getAiTranslationLogs({
          activeProvider: "gemini",
          activeModel: "gemini-flash-lite-latest",
        });
        assert.strictEqual(cleared.totalCount, 0);
        assert.strictEqual(cleared.summary.activeModelStatus, "untested");
      } finally {
        mock.restore();
      }
    });
  });

  describe("localizeInternalLinksInHtml", () => {
    const samplePageLinkMap = {
      1002: {
        id: 1002,
        slug: "boenden",
        slug_mode: "separate",
        active_languages: ["sv", "en"],
        status: "PUBLISHED",
        page_title: "Våra boenden",
        translations: [
          { locale: "sv", slug: "boenden", page_title: "Våra boenden" },
          { locale: "en", slug: "accommodations", page_title: "Accommodations" },
        ],
      },
      1006: {
        id: 1006,
        slug: "om-oss",
        slug_mode: "separate",
        active_languages: ["sv", "en"],
        status: "PUBLISHED",
        page_title: "Om oss",
        translations: [
          { locale: "sv", slug: "om-oss", page_title: "Om oss" },
          { locale: "en", slug: "about", page_title: "About us" },
        ],
      },
      1009: {
        id: 1009,
        slug: "endast-sv",
        slug_mode: "separate",
        active_languages: ["sv"],
        status: "PUBLISHED",
        page_title: "Endast svenska",
        translations: [
          { locale: "sv", slug: "endast-sv", page_title: "Endast svenska" },
        ],
      },
    };

    it("rewrites CMS smart links (with and without href) to the active target locale", () => {
      const input =
        '<p>See <a data-cms-link-type="page" data-page-id="1002" data-page-locale="sv">our cottages</a> and <a href="/boenden" data-cms-link-type="page" data-page-id="1002" data-page-locale="sv">accommodations</a>.</p>';
      const output = localizeInternalLinksInHtml({
        html: input,
        sourceLang: "sv",
        targetLang: "en",
        pageLinkMap: samplePageLinkMap,
        defaultLanguage: "sv",
        urlPrefixMode: "without-prefix",
      });

      assert.ok(output.includes('data-page-locale="en"'));
      assert.ok(output.includes('href="/en/accommodations"'));
      assert.ok(!output.includes('data-page-locale="sv"'));
      assert.ok(!output.includes('href="/boenden"'));
    });

    it("preserves smart link locale when target locale is not active on the referenced page", () => {
      const input =
        '<p><a data-cms-link-type="page" data-page-id="1009" data-page-locale="sv">Swedish page</a></p>';
      const output = localizeInternalLinksInHtml({
        html: input,
        sourceLang: "sv",
        targetLang: "en",
        pageLinkMap: samplePageLinkMap,
        defaultLanguage: "sv",
        urlPrefixMode: "without-prefix",
      });

      assert.ok(output.includes('data-page-locale="sv"'));
      assert.ok(output.includes('href="/endast-sv"'));
    });

    it("rewrites root-relative source-language links (with query/hash) and leaves unmatched/external links untouched", () => {
      const input =
        '<p><a href="/sv/om-oss?tab=1#team">About</a> | <a href="/om-oss">About short</a> | <a href="/endast-sv">Only sv</a> | <a href="/okand">Unknown</a> | <a href="https://example.com/sv/om-oss">External</a> | <a href="mailto:test@example.com">Mail</a></p>';
      const output = localizeInternalLinksInHtml({
        html: input,
        sourceLang: "sv",
        targetLang: "en",
        pageLinkMap: samplePageLinkMap,
        defaultLanguage: "sv",
        urlPrefixMode: "without-prefix",
      });

      assert.ok(output.includes('href="/en/about?tab=1#team"'));
      assert.ok(output.includes('href="/en/about"'));
      assert.ok(output.includes('href="/endast-sv"'));
      assert.ok(output.includes('href="/okand"'));
      assert.ok(output.includes('href="https://example.com/sv/om-oss"'));
      assert.ok(output.includes('href="mailto:test@example.com"'));
    });
  });

  describe("structured fieldContext prompts, sanitization, and slugification", () => {
    it("validates allowed fieldContext values", () => {
      assert.strictEqual(isTranslationFieldContext("general"), true);
      assert.strictEqual(isTranslationFieldContext("section-name"), true);
      assert.strictEqual(isTranslationFieldContext("page-title"), true);
      assert.strictEqual(isTranslationFieldContext("link-text"), true);
      assert.strictEqual(isTranslationFieldContext("slug"), true);
      assert.strictEqual(isTranslationFieldContext("meta-title"), true);
      assert.strictEqual(isTranslationFieldContext("meta-description"), true);
      assert.strictEqual(isTranslationFieldContext("html-raw"), false);
      assert.strictEqual(isTranslationFieldContext(123), false);
    });

    it("adds context-specific plain-text and slug instructions to system prompt", () => {
      const slugPrompt = buildTranslationPrompts({
        text: "boenden/strandvillan",
        sourceLang: "sv",
        targetLang: "de",
        format: "plain",
        fieldContext: "slug",
        contextHint: 'Page titles: sv="Strandvillan", en="Strandvillan", de="Strandvillan"',
      });
      assert.ok(slugPrompt.systemPrompt.includes("URL slug"));
      assert.ok(slugPrompt.systemPrompt.includes("lowercase ASCII"));
      assert.ok(slugPrompt.systemPrompt.includes("subdirectories"));
      assert.ok(slugPrompt.systemPrompt.includes("proper nouns"));
      assert.ok(slugPrompt.userPrompt.includes('Reference context: Page titles: sv="Strandvillan"'));

      const metaPrompt = buildTranslationPrompts({
        text: "Kort beskrivning",
        sourceLang: "sv",
        targetLang: "en",
        format: "plain",
        fieldContext: "meta-description",
      });
      assert.ok(metaPrompt.systemPrompt.includes("160 characters"));

      const titlePrompt = buildTranslationPrompts({
        text: "Våra boenden",
        sourceLang: "sv",
        targetLang: "de",
        format: "plain",
        fieldContext: "meta-title",
      });
      assert.ok(titlePrompt.systemPrompt.includes("60 characters"));
    });

    it("sanitizes, transliterates, preserves subdirectories, drops empty, and deduplicates slug candidates", () => {
      const result = postProcessTranslationCandidates(
        [
          { text: "/Våra Boenden & Stugor!", style: "Natural" },
          { text: "vara-boenden-stugor", style: "Duplicate" },
          { text: "Unsere Unterkünfte / Straße", style: "German" },
          { text: "/Våra Boenden / Gotland / Sjöstugan!", style: "Nested" },
          { text: "!!! --- ///" },
        ],
        "slug"
      );

      assert.deepStrictEqual(result, [
        { text: "vara-boenden-stugor", style: "Natural" },
        { text: "unsere-unterkunfte/strasse", style: "German" },
        { text: "vara-boenden/gotland/sjostugan", style: "Nested" },
      ]);
    });

    it("strips accidental HTML tags and collapses newlines for singleline plain contexts", () => {
      const titles = postProcessTranslationCandidates(
        [
          { text: "<strong>Our   Accommodations</strong>\nToday", style: "Natural" },
          { text: "our accommodations today" },
        ],
        "page-title"
      );
      assert.deepStrictEqual(titles, [
        { text: "Our Accommodations Today", style: "Natural" },
      ]);

      const descriptions = postProcessTranslationCandidates(
        [{ text: "<p>Line one.</p>\n\n\n<p>Line two.</p>" }],
        "meta-description"
      );
      assert.deepStrictEqual(descriptions, [
        { text: "Line one.\n\nLine two." },
      ]);
    });

    it("translateText post-processes slug candidates end-to-end and rejects invalid fieldContext/richtext combos", async () => {
      const sameSlug = await translateText({
        text: "Våra Boenden!",
        sourceLang: "sv",
        targetLang: "sv",
        format: "plain",
        fieldContext: "slug",
      });
      assert.strictEqual(sameSlug.success, true);
      assert.strictEqual(sameSlug.translatedText, "vara-boenden");

      const mock = setupMockSettingsStore({
        [AI_TRANSLATION_SETTING_KEY]: JSON.stringify({
          enabled: true,
          provider: "gemini",
          model: "gemini-flash-lite-latest",
          variantCount: 3,
          encryptedApiKey: encryptSecret("test-gemini-key"),
        }),
      });
      try {
        const res = await translateText(
          {
            text: "vara-boenden",
            sourceLang: "sv",
            targetLang: "de",
            format: "plain",
            fieldContext: "slug",
          },
          {
            fetchFn: async () =>
              jsonResponse({
                candidates: [
                  {
                    content: {
                      parts: [
                        {
                          text: JSON.stringify({
                            candidates: [
                              { text: "Unsere Unterkünfte!", style: "Natural" },
                              { text: "Ferienhäuser", style: "Concise" },
                            ],
                          }),
                        },
                      ],
                    },
                  },
                ],
              }),
          }
        );
        assert.strictEqual(res.success, true);
        assert.strictEqual(res.translatedText, "unsere-unterkunfte");
        assert.deepStrictEqual(res.candidates, [
          { text: "unsere-unterkunfte", style: "Natural" },
          { text: "ferienhauser", style: "Concise" },
        ]);
      } finally {
        mock.restore();
      }

      const invalidContextReq = await createAuthRequest(
        "http://localhost:3000/api/cms/translate",
        "POST",
        "EDITOR",
        {
          text: "Hello",
          sourceLang: "en",
          targetLang: "sv",
          format: "plain",
          fieldContext: "bogus",
        }
      );
      const invalidContextRes = await handleTranslate(invalidContextReq);
      assert.strictEqual(invalidContextRes.status, 400);

      const badComboReq = await createAuthRequest(
        "http://localhost:3000/api/cms/translate",
        "POST",
        "EDITOR",
        {
          text: "<p>Hello</p>",
          sourceLang: "en",
          targetLang: "sv",
          format: "richtext",
          fieldContext: "slug",
        }
      );
      const badComboRes = await handleTranslate(badComboReq);
      assert.strictEqual(badComboRes.status, 400);
    });
  });

  describe("batch translation (single request for multiple fields)", () => {
    it("builds batch prompts and parses/sanitizes mixed plain-text and slug fields", () => {
      const items = [
        {
          id: "pageTitle:en",
          text: "Våra boenden",
          targetLang: "en",
          fieldContext: "page-title" as const,
        },
        {
          id: "urlSlug:de",
          text: "vara-boenden",
          targetLang: "de",
          fieldContext: "slug" as const,
          contextHint: 'Page titles: sv="Strandvillan", de="Strandvillan"',
        },
        {
          id: "metaDescription:en",
          text: "Boka direkt vid havet.",
          targetLang: "en",
          fieldContext: "meta-description" as const,
        },
      ];

      const { systemPrompt, userPrompt } = buildBatchTranslationPrompts({
        sourceLang: "sv",
        items,
      });
      assert.ok(systemPrompt.includes('"translations"'));
      assert.ok(systemPrompt.includes("slug"));
      assert.ok(systemPrompt.includes("subdirectory"));
      assert.ok(systemPrompt.includes("proper nouns"));
      assert.ok(userPrompt.includes("pageTitle:en"));
      assert.ok(userPrompt.includes("urlSlug:de"));
      assert.ok(userPrompt.includes("contextHint"));

      const parsed = parseBatchTranslations(
        JSON.stringify({
          translations: {
            "pageTitle:en": "<strong>Our  Accommodations</strong>",
            "urlSlug:de": "/Unsere Unterkünfte & Häuser!",
            "metaDescription:en": "<p>Book directly by the sea.</p>",
          },
        }),
        items
      );

      assert.deepStrictEqual(parsed, {
        "pageTitle:en": "Our Accommodations",
        "urlSlug:de": "unsere-unterkunfte-hauser",
        "metaDescription:en": "Book directly by the sea.",
      });
    });

    it("translateBatch sends a single upstream call and handles same-language items locally", async () => {
      let fetchCalls = 0;
      const mock = setupMockSettingsStore({
        [AI_TRANSLATION_SETTING_KEY]: JSON.stringify({
          enabled: true,
          provider: "gemini",
          model: "gemini-flash-lite-latest",
          variantCount: 1,
          encryptedApiKey: encryptSecret("test-gemini-key"),
        }),
      });
      try {
        const result = await translateBatch(
          {
            sourceLang: "sv",
            items: [
              {
                id: "sameSlug",
                text: "Våra Boenden!",
                targetLang: "sv",
                fieldContext: "slug",
              },
              {
                id: "titleEn",
                text: "Strandvillan",
                targetLang: "en",
                fieldContext: "page-title",
              },
              {
                id: "slugDe",
                text: "strandvillan",
                targetLang: "de",
                fieldContext: "slug",
              },
            ],
          },
          {
            fetchFn: async () => {
              fetchCalls += 1;
              return jsonResponse({
                candidates: [
                  {
                    content: {
                      parts: [
                        {
                          text: JSON.stringify({
                            translations: {
                              titleEn: "Beach Villa",
                              slugDe: "Strand Villa / Gotland!",
                            },
                          }),
                        },
                      ],
                    },
                  },
                ],
              });
            },
          }
        );

        assert.strictEqual(result.success, true);
        assert.strictEqual(fetchCalls, 1);
        assert.deepStrictEqual(result.translations, {
          sameSlug: "vara-boenden",
          titleEn: "Beach Villa",
          slugDe: "strand-villa/gotland",
        });
      } finally {
        mock.restore();
      }
    });

    it("handleTranslateBatch enforces auth (401/403) and validates request body (400)", async () => {
      const unauthReq = new NextRequest(
        "http://localhost:3000/api/cms/translate/batch",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            sourceLang: "sv",
            items: [{ id: "1", text: "Hej", targetLang: "en" }],
          }),
        }
      );
      assert.strictEqual((await handleTranslateBatch(unauthReq)).status, 401);

      const viewerReq = await createAuthRequest(
        "http://localhost:3000/api/cms/translate/batch",
        "POST",
        "VIEWER",
        {
          sourceLang: "sv",
          items: [{ id: "1", text: "Hej", targetLang: "en" }],
        }
      );
      assert.strictEqual((await handleTranslateBatch(viewerReq)).status, 403);

      const emptyReq = await createAuthRequest(
        "http://localhost:3000/api/cms/translate/batch",
        "POST",
        "EDITOR",
        { sourceLang: "sv", items: [] }
      );
      assert.strictEqual((await handleTranslateBatch(emptyReq)).status, 400);

      const dupReq = await createAuthRequest(
        "http://localhost:3000/api/cms/translate/batch",
        "POST",
        "EDITOR",
        {
          sourceLang: "sv",
          items: [
            { id: "same", text: "Hej", targetLang: "en" },
            { id: "same", text: "Värld", targetLang: "de" },
          ],
        }
      );
      assert.strictEqual((await handleTranslateBatch(dupReq)).status, 400);

      const badContextReq = await createAuthRequest(
        "http://localhost:3000/api/cms/translate/batch",
        "POST",
        "EDITOR",
        {
          sourceLang: "sv",
          items: [
            {
              id: "1",
              text: "Hej",
              targetLang: "en",
              fieldContext: "invalid-ctx",
            },
          ],
        }
      );
      assert.strictEqual((await handleTranslateBatch(badContextReq)).status, 400);

      const oversizedHintSingle = await createAuthRequest(
        "http://localhost:3000/api/cms/translate",
        "POST",
        "EDITOR",
        {
          text: "boenden/strandvillan",
          sourceLang: "sv",
          targetLang: "de",
          format: "plain",
          fieldContext: "slug",
          contextHint: "x".repeat(501),
        }
      );
      assert.strictEqual((await handleTranslate(oversizedHintSingle)).status, 400);

      const nonStringHintBatch = await createAuthRequest(
        "http://localhost:3000/api/cms/translate/batch",
        "POST",
        "EDITOR",
        {
          sourceLang: "sv",
          items: [
            {
              id: "1",
              text: "boenden/strandvillan",
              targetLang: "de",
              fieldContext: "slug",
              contextHint: 123,
            },
          ],
        }
      );
      assert.strictEqual((await handleTranslateBatch(nonStringHintBatch)).status, 400);
    });
  });
});
