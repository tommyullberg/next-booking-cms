import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  ADMIN_AI_MULTILINE_VIEW_MODE_STORAGE_KEY,
  ADMIN_AI_SINGLELINE_VIEW_MODE_STORAGE_KEY,
  buildPageTitlesContextHint,
  readStoredAdminAiViewMode,
  writeStoredAdminAiViewMode,
} from "../ai-field-translator";
import {
  CANDIDATES_SINGLELINE_VIEW_MODE_STORAGE_KEY,
  CANDIDATES_VIEW_MODE_STORAGE_KEY,
  readStoredCandidatesViewMode,
  writeStoredCandidatesViewMode,
} from "@cms/components/inline-editor/translation-candidates-panel";
import { resolvePageListActiveLanguages } from "../../views/pages-view";

describe("Admin Structured Field AI View Mode Persistence", () => {
  it("uses dedicated keys and defaults to list for singleline and arrows for multiline", () => {
    assert.strictEqual(
      ADMIN_AI_SINGLELINE_VIEW_MODE_STORAGE_KEY,
      "cms_ai_admin_fields_view_mode_singleline"
    );
    assert.strictEqual(
      ADMIN_AI_MULTILINE_VIEW_MODE_STORAGE_KEY,
      "cms_ai_admin_fields_view_mode_multiline"
    );

    assert.strictEqual(readStoredAdminAiViewMode(false), "list");
    assert.strictEqual(readStoredAdminAiViewMode(true), "arrows");
  });

  it("keeps all four view-mode localStorage keys independent", () => {
    const store = new Map<string, string>();
    const prevWindow = (globalThis as { window?: unknown }).window;
    (globalThis as { window?: unknown }).window = {
      localStorage: {
        getItem: (k: string) => store.get(k) ?? null,
        setItem: (k: string, v: string) => {
          store.set(k, v);
        },
      },
    };

    try {
      writeStoredAdminAiViewMode("arrows", false);
      writeStoredAdminAiViewMode("list", true);
      writeStoredCandidatesViewMode("list", "singleline");
      writeStoredCandidatesViewMode("arrows", "richtext");

      assert.strictEqual(readStoredAdminAiViewMode(false), "arrows");
      assert.strictEqual(readStoredAdminAiViewMode(true), "list");
      assert.strictEqual(readStoredCandidatesViewMode("singleline"), "list");
      assert.strictEqual(readStoredCandidatesViewMode("richtext"), "arrows");

      assert.strictEqual(store.size, 4);
      assert.strictEqual(store.get(ADMIN_AI_SINGLELINE_VIEW_MODE_STORAGE_KEY), "arrows");
      assert.strictEqual(store.get(ADMIN_AI_MULTILINE_VIEW_MODE_STORAGE_KEY), "list");
      assert.strictEqual(store.get(CANDIDATES_SINGLELINE_VIEW_MODE_STORAGE_KEY), "list");
      assert.strictEqual(store.get(CANDIDATES_VIEW_MODE_STORAGE_KEY), "arrows");
    } finally {
      if (prevWindow === undefined) {
        delete (globalThis as { window?: unknown }).window;
      } else {
        (globalThis as { window?: unknown }).window = prevWindow;
      }
    }
  });
});

describe("resolvePageListActiveLanguages", () => {
  it("shows newly activated languages even without translation rows", () => {
    const result = resolvePageListActiveLanguages(
      { active_languages: ["sv", "en", "de"], translations: [{ locale: "en" }] },
      "sv",
      ["sv", "en", "de"]
    );
    assert.deepStrictEqual(result, ["sv", "en", "de"]);
  });

  it("hides deactivated languages even when preserved translation rows still exist", () => {
    const result = resolvePageListActiveLanguages(
      {
        active_languages: ["sv", "en"],
        translations: [{ locale: "en" }, { locale: "de" }],
      },
      "sv",
      ["sv", "en", "de"]
    );
    assert.deepStrictEqual(result, ["sv", "en"]);
  });

  it("falls back to defaultLanguage plus translation locales for legacy pages", () => {
    const result = resolvePageListActiveLanguages(
      { active_languages: null, translations: [{ locale: "en" }, { locale: "de" }] },
      "sv"
    );
    assert.deepStrictEqual(result, ["sv", "en", "de"]);
  });
});

describe("buildPageTitlesContextHint", () => {
  it("formats active multi-language page titles cleanly", () => {
    const hint = buildPageTitlesContextHint({
      defaultLanguage: "sv",
      primaryTitle: "Strandvillan",
      translations: {
        en: { pageTitle: "Strandvillan" },
        de: { pageTitle: "Strandvillan" },
      },
      activeLocales: ["sv", "en", "de"],
    });
    assert.strictEqual(
      hint,
      'Page titles: sv="Strandvillan", en="Strandvillan", de="Strandvillan"'
    );
  });

  it("returns shared title notice when useSamePageTitle is enabled and undefined when empty", () => {
    assert.strictEqual(
      buildPageTitlesContextHint({
        defaultLanguage: "sv",
        primaryTitle: "Sjöstugan",
        translations: { en: { pageTitle: "Other" } },
        activeLocales: ["sv", "en"],
        useSamePageTitle: true,
      }),
      'Page title (same across all languages): "Sjöstugan"'
    );
    assert.strictEqual(
      buildPageTitlesContextHint({
        defaultLanguage: "sv",
        primaryTitle: "   ",
        translations: {},
        activeLocales: ["sv", "en"],
      }),
      undefined
    );
  });
});
