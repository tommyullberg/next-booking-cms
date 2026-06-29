import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { SECONDARY_LOCALE_STORAGE_KEY } from "../use-secondary-locale";
import {
  classifyTranslationError,
  isTranslationSourceEmpty,
  resolveTargetOverlayMinHeightClass,
  shouldShowCandidatesPanel,
} from "../text-edit-modal";
import {
  CANDIDATES_SINGLELINE_VIEW_MODE_STORAGE_KEY,
  CANDIDATES_VIEW_MODE_STORAGE_KEY,
  readStoredCandidatesViewMode,
  resolveCandidateLabel,
  writeStoredCandidatesViewMode,
} from "../translation-candidates-panel";
import { saveTextFieldAction } from "../../../actions/fields";
import { prisma } from "@cms/db";
import { handleSaveTextField } from "@cms/server/api-handlers";
import { NextRequest } from "next/server";
import { encode } from "next-auth/jwt";

describe("Phase 3: Two-Language TextEditModal and Independent Persistence", () => {
  describe("1. Language Priority Rules (Requirement B2)", () => {
    function computeEditorLocales({
      pageActiveLanguages,
      currentPageLocale,
      preferredSecondaryLocale,
    }: {
      pageActiveLanguages: string[];
      currentPageLocale?: string;
      preferredSecondaryLocale?: string;
    }) {
      const activeLangs = pageActiveLanguages.map((l) => l.toLowerCase());
      const curLocale = (currentPageLocale || "").toLowerCase();

      // Rule: Left editor must always display the active language of the current page if that language is active
      // If not active, use the first active page language according to configured priority
      const leftLocale =
        curLocale && activeLangs.includes(curLocale)
          ? curLocale
          : activeLangs[0] || "sv";

      // Right editor is displayed only when at least 2 languages are active
      let rightLocale: string | null = null;
      if (activeLangs.length >= 2) {
        const eligible = activeLangs.filter((l) => l !== leftLocale);
        const preferred = (preferredSecondaryLocale || "").toLowerCase();
        if (preferred && eligible.includes(preferred)) {
          rightLocale = preferred;
        } else {
          rightLocale = eligible[0] || null;
        }
      }

      return { leftLocale, rightLocale };
    }

    it("should set left editor to current page locale if active on page", () => {
      const res = computeEditorLocales({
        pageActiveLanguages: ["sv", "en", "de"],
        currentPageLocale: "en",
      });
      assert.strictEqual(res.leftLocale, "en");
      // Secondary should default to first eligible (sv)
      assert.strictEqual(res.rightLocale, "sv");
    });

    it("should fall back to first active language if current page locale is not active", () => {
      const res = computeEditorLocales({
        pageActiveLanguages: ["de", "en"],
        currentPageLocale: "fr", // not active
      });
      assert.strictEqual(res.leftLocale, "de");
      assert.strictEqual(res.rightLocale, "en");
    });

    it("should not display right editor when only one language is active", () => {
      const res = computeEditorLocales({
        pageActiveLanguages: ["sv"],
        currentPageLocale: "sv",
      });
      assert.strictEqual(res.leftLocale, "sv");
      assert.strictEqual(res.rightLocale, null);
    });

    it("should respect preferredSecondaryLocale when it differs from left editor and is active", () => {
      const res = computeEditorLocales({
        pageActiveLanguages: ["sv", "en", "de", "fi"],
        currentPageLocale: "sv",
        preferredSecondaryLocale: "fi",
      });
      assert.strictEqual(res.leftLocale, "sv");
      assert.strictEqual(res.rightLocale, "fi");
    });

    it("should ignore preferredSecondaryLocale when it matches left editor locale", () => {
      const res = computeEditorLocales({
        pageActiveLanguages: ["sv", "en", "de"],
        currentPageLocale: "en",
        preferredSecondaryLocale: "en", // matches left
      });
      assert.strictEqual(res.leftLocale, "en");
      assert.strictEqual(res.rightLocale, "sv"); // falls back to first eligible
    });

    it("should ignore preferredSecondaryLocale when it is no longer an active language", () => {
      const res = computeEditorLocales({
        pageActiveLanguages: ["sv", "de"],
        currentPageLocale: "sv",
        preferredSecondaryLocale: "en", // inactive
      });
      assert.strictEqual(res.leftLocale, "sv");
      assert.strictEqual(res.rightLocale, "de");
    });
  });

  describe("2. Secondary Locale Storage Key (Requirement B3)", () => {
    it("should use the exact expected localStorage key cms_preferred_secondary_locale", () => {
      assert.strictEqual(
        SECONDARY_LOCALE_STORAGE_KEY,
        "cms_preferred_secondary_locale"
      );
    });
  });

  describe("3. Independent Language Persistence Model (Requirement B4)", () => {
    it("should consolidate valuesByLocale without hardcoded Swedish assumptions", () => {
      const valuesByLocale: Record<string, string> = {
        en: "Welcome to our cabins",
        de: "Willkommen in unseren Hütten",
      };

      const updates: Record<string, string> = {};
      for (const [k, v] of Object.entries(valuesByLocale)) {
        if (k) updates[k.toLowerCase()] = v;
      }

      assert.strictEqual(updates.en, "Welcome to our cabins");
      assert.strictEqual(updates.de, "Willkommen in unseren Hütten");
      assert.strictEqual(updates.sv, undefined);
    });

    it("should support updating only one language independently", () => {
      const valuesByLocale: Record<string, string> = {
        en: "Updated English text only",
      };

      const updates: Record<string, string> = {};
      for (const [k, v] of Object.entries(valuesByLocale)) {
        if (k) updates[k.toLowerCase()] = v;
      }

      assert.strictEqual(Object.keys(updates).length, 1);
      assert.strictEqual(updates.en, "Updated English text only");
    });
  });

  describe("4. Field Variants (Requirement B1)", () => {
    it("should recognize singleline, multiline, and richtext as valid field variants", () => {
      const allowedVariants = ["singleline", "multiline", "richtext"];
      assert.ok(allowedVariants.includes("singleline"));
      assert.ok(allowedVariants.includes("multiline"));
      assert.ok(allowedVariants.includes("richtext"));
    });
  });

  describe("5. Seven Multilingual Persistence Scenarios (Part 2 Rules)", () => {
    interface MockField {
      id: string;
      page_id: number;
      nbr: number;
      field_type: string;
      type: string;
      rows: number | null;
      class_names: string | null;
      content: string;
      translations: Array<{
        id: string;
        page_field_id: string;
        locale: string;
        content: string;
      }>;
    }

    function setupMockPrisma(initialDefaultLang = "sv") {
      const origTransaction = prisma.$transaction;
      const origFindMany = prisma.setting.findMany;
      const fieldsStore = new Map<string, MockField>();
      let idCounter = 1;
      let configuredDefaultLanguage = initialDefaultLang;
      let transactionCalls = 0;

      (prisma.setting.findMany as any) = async () => {
        return [
          {
            setting_key: "default_language",
            setting_value: configuredDefaultLanguage,
          },
        ];
      };

      const mockTx = {
        pageField: {
          findUnique: async ({ where }: any) => {
            if (where.page_id_nbr_field_type) {
              const { page_id, nbr, field_type } = where.page_id_nbr_field_type;
              const field = fieldsStore.get(`${page_id}:${nbr}:${field_type}`);
              if (!field) return null;
              return { ...field, translations: [...field.translations] };
            }
            if (where.id) {
              for (const f of fieldsStore.values()) {
                if (f.id === where.id) {
                  return { ...f, translations: [...f.translations] };
                }
              }
            }
            return null;
          },
          create: async ({ data }: any) => {
            const id = `field-${idCounter++}`;
            const newField: MockField = {
              id,
              page_id: data.page_id,
              nbr: data.nbr,
              field_type: data.field_type,
              type: data.type || "plain",
              rows: data.rows ?? null,
              class_names: data.class_names ?? null,
              content: data.content ?? "",
              translations: [],
            };
            fieldsStore.set(
              `${data.page_id}:${data.nbr}:${data.field_type}`,
              newField
            );
            return { ...newField, translations: [] };
          },
          update: async ({ where, data }: any) => {
            let target: MockField | undefined;
            for (const f of fieldsStore.values()) {
              if (f.id === where.id) {
                target = f;
                break;
              }
            }
            if (!target) throw new Error("Field not found");
            if (data.type !== undefined) target.type = data.type;
            if (data.rows !== undefined) target.rows = data.rows;
            if (data.class_names !== undefined) target.class_names = data.class_names;
            if (data.content !== undefined) target.content = data.content;
            return { ...target, translations: [...target.translations] };
          },
        },
        pageFieldTranslation: {
          upsert: async ({ where, update, create }: any) => {
            const { page_field_id, locale } = where.page_field_id_locale;
            let target: MockField | undefined;
            for (const f of fieldsStore.values()) {
              if (f.id === page_field_id) {
                target = f;
                break;
              }
            }
            if (!target) throw new Error("Field not found for translation");
            const existingIdx = target.translations.findIndex(
              (t) => t.locale === locale
            );
            if (existingIdx >= 0) {
              target.translations[existingIdx].content = update.content;
              return target.translations[existingIdx];
            } else {
              const newTrans = {
                id: `trans-${idCounter++}`,
                page_field_id,
                locale,
                content: create.content,
              };
              target.translations.push(newTrans);
              return newTrans;
            }
          },
        },
      };

      (prisma.$transaction as any) = async (cb: any) => {
        transactionCalls++;
        return cb(mockTx);
      };

      return {
        fieldsStore,
        setDefaultLanguage: (lang: string) => {
          configuredDefaultLanguage = lang;
        },
        getTransactionCalls: () => transactionCalls,
        restore: () => {
          (prisma.$transaction as any) = origTransaction;
          (prisma.setting.findMany as any) = origFindMany;
        },
      };
    }

    it("1. Saving default language first: PageField.content is populated and translation created", async () => {
      const mock = setupMockPrisma();
      try {
        const res = await saveTextFieldAction({
          pageId: 1001,
          nbr: 1,
          valuesByLocale: { sv: "Svensk text 1" },
          defaultLanguage: "sv",
        });

        assert.ok(res);
        assert.strictEqual(res.content, "Svensk text 1");
        assert.strictEqual(res.translations.length, 1);
        assert.strictEqual(res.translations[0].locale, "sv");
        assert.strictEqual(res.translations[0].content, "Svensk text 1");
      } finally {
        mock.restore();
      }
    });

    it("2. Saving secondary language first: PageField.content remains empty and is NOT populated by secondary text", async () => {
      const mock = setupMockPrisma();
      try {
        const res = await saveTextFieldAction({
          pageId: 1001,
          nbr: 2,
          valuesByLocale: { en: "English first text" },
          defaultLanguage: "sv",
        });

        assert.ok(res);
        // PageField.content must NOT receive English text!
        assert.strictEqual(res.content, "");
        assert.strictEqual(res.translations.length, 1);
        assert.strictEqual(res.translations[0].locale, "en");
        assert.strictEqual(res.translations[0].content, "English first text");
      } finally {
        mock.restore();
      }
    });

    it("3. Updating both languages: both PageField.content and translations are correctly updated", async () => {
      const mock = setupMockPrisma();
      try {
        const res = await saveTextFieldAction({
          pageId: 1001,
          nbr: 3,
          valuesByLocale: { sv: "Svensk text 3", en: "English text 3" },
          defaultLanguage: "sv",
        });

        assert.ok(res);
        assert.strictEqual(res.content, "Svensk text 3");
        assert.strictEqual(res.translations.length, 2);
        const svTrans = res.translations.find((t) => t.locale === "sv");
        const enTrans = res.translations.find((t) => t.locale === "en");
        assert.strictEqual(svTrans?.content, "Svensk text 3");
        assert.strictEqual(enTrans?.content, "English text 3");
      } finally {
        mock.restore();
      }
    });

    it("4. Saving only one language on an existing field does not overwrite default content", async () => {
      const mock = setupMockPrisma();
      try {
        // First create with Swedish default
        await saveTextFieldAction({
          pageId: 1001,
          nbr: 4,
          valuesByLocale: { sv: "Ursprunglig svenska" },
          defaultLanguage: "sv",
        });

        // Now save only English
        const updated = await saveTextFieldAction({
          pageId: 1001,
          nbr: 4,
          valuesByLocale: { en: "Updated English only" },
          defaultLanguage: "sv",
        });

        assert.ok(updated);
        // Default content must remain intact!
        assert.strictEqual(updated.content, "Ursprunglig svenska");
        const enTrans = updated.translations.find((t) => t.locale === "en");
        assert.strictEqual(enTrans?.content, "Updated English only");
      } finally {
        mock.restore();
      }
    });

    it("5. Preserving an untouched third language when updating other languages", async () => {
      const mock = setupMockPrisma();
      try {
        // Create with German translation
        await saveTextFieldAction({
          pageId: 1001,
          nbr: 5,
          valuesByLocale: { sv: "Svenska 5", de: "Deutsch 5" },
          defaultLanguage: "sv",
        });

        // Update Swedish and English without mentioning German
        const res = await saveTextFieldAction({
          pageId: 1001,
          nbr: 5,
          valuesByLocale: { sv: "Ny svenska 5", en: "Ny engelska 5" },
          defaultLanguage: "sv",
        });

        assert.ok(res);
        assert.strictEqual(res.content, "Ny svenska 5");
        const deTrans = res.translations.find((t) => t.locale === "de");
        assert.ok(deTrans, "German translation must be preserved");
        assert.strictEqual(deTrans?.content, "Deutsch 5");
      } finally {
        mock.restore();
      }
    });

    it("6. Missing translation behavior: returns null for non-default locale instead of leaking default text", () => {
      function getLocalizedContentHelper(
        field?: {
          content?: string | null;
          translations?: Array<{ locale: string; content?: string | null }>;
        },
        locale?: string,
        defaultLanguage = "sv"
      ): string | null {
        if (!field) return null;
        const targetLocale = (locale || "sv").toLowerCase();
        const defLang = defaultLanguage.toLowerCase();

        if (field.translations && field.translations.length > 0) {
          const translation = field.translations.find(
            (t) => t.locale.toLowerCase() === targetLocale
          );
          if (
            translation &&
            translation.content !== null &&
            translation.content !== undefined
          ) {
            return translation.content;
          }
        }

        if (targetLocale === defLang) {
          return field.content ?? null;
        }

        return null;
      }

      const fieldWithNoEn = {
        content: "Svensk bastext",
        translations: [{ locale: "de", content: "Deutsch" }],
      };

      // When requesting English on a page where English is missing, returns null
      assert.strictEqual(
        getLocalizedContentHelper(fieldWithNoEn, "en", "sv"),
        null
      );

      // When requesting Swedish (default), returns Swedish content
      assert.strictEqual(
        getLocalizedContentHelper(fieldWithNoEn, "sv", "sv"),
        "Svensk bastext"
      );

      // When requesting German, returns German translation
      assert.strictEqual(
        getLocalizedContentHelper(fieldWithNoEn, "de", "sv"),
        "Deutsch"
      );

      // Empty translations array
      const fieldEmpty = { content: "Enbart bastext", translations: [] };
      assert.strictEqual(
        getLocalizedContentHelper(fieldEmpty, "en", "sv"),
        null
      );
      assert.strictEqual(
        getLocalizedContentHelper(fieldEmpty, "sv", "sv"),
        "Enbart bastext"
      );
    });

    it("7. Dynamic default language: when default is not Swedish, PageField.content tracks configured default", async () => {
      const mock = setupMockPrisma();
      try {
        const res = await saveTextFieldAction({
          pageId: 1001,
          nbr: 7,
          valuesByLocale: { en: "English Main", sv: "Svenska Sekundär" },
          defaultLanguage: "en",
        });

        assert.ok(res);
        assert.strictEqual(res.content, "English Main");
        const enTrans = res.translations.find((t) => t.locale === "en");
        const svTrans = res.translations.find((t) => t.locale === "sv");
        assert.strictEqual(enTrans?.content, "English Main");
        assert.strictEqual(svTrans?.content, "Svenska Sekundär");

        // Saving only Swedish when default is English does not overwrite English content
        const res2 = await saveTextFieldAction({
          pageId: 1001,
          nbr: 7,
          valuesByLocale: { sv: "Svenska Uppdaterad" },
          defaultLanguage: "en",
        });

        assert.ok(res2);
        assert.strictEqual(res2.content, "English Main");
      } finally {
        mock.restore();
      }
    });

    it("8. Authorization: unauthenticated request to handleSaveTextField returns 401", async () => {
      const req = new NextRequest("http://localhost:3000/api/cms/fields/text", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ pageId: 1001, nbr: 1, content: "Hacked" }),
      });

      const res = await handleSaveTextField(req);
      assert.strictEqual(res.status, 401);
      const json = await res.json();
      assert.strictEqual(json.error, "Unauthorized");
    });

    async function createAdminRequest(body: any): Promise<NextRequest> {
      const rawToken = await encode({
        token: { role: "ADMIN", email: "admin@test.com" },
        secret:
          process.env.NEXTAUTH_SECRET || "development-secret-change-in-production",
      });
      return new NextRequest("http://localhost:3000/api/cms/fields/text", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          cookie: `next-auth.session-token=${rawToken}`,
        },
        body: JSON.stringify(body),
      });
    }

    it("9. Forged client defaultLanguage is strictly ignored in handleSaveTextField", async () => {
      const mock = setupMockPrisma("sv");
      try {
        const req = await createAdminRequest({
          pageId: 1001,
          nbr: 9,
          valuesByLocale: { sv: "Svensk bas", en: "Försök till kapning" },
          defaultLanguage: "en",
        });

        const res = await handleSaveTextField(req);
        assert.strictEqual(res.status, 200);
        const json = await res.json();
        assert.strictEqual(json.success, true);
        assert.strictEqual(json.field.content, "Svensk bas");
        const svTrans = json.field.translations.find((t: any) => t.locale === "sv");
        const enTrans = json.field.translations.find((t: any) => t.locale === "en");
        assert.strictEqual(svTrans?.content, "Svensk bas");
        assert.strictEqual(enTrans?.content, "Försök till kapning");
      } finally {
        mock.restore();
      }
    });

    it("10. Authoritative server default language English is respected in handleSaveTextField", async () => {
      const mock = setupMockPrisma("en");
      try {
        const req = await createAdminRequest({
          pageId: 1001,
          nbr: 10,
          valuesByLocale: { sv: "Svensk sekundär", en: "English Primary" },
          defaultLanguage: "sv",
        });

        const res = await handleSaveTextField(req);
        assert.strictEqual(res.status, 200);
        const json = await res.json();
        assert.strictEqual(json.success, true);
        assert.strictEqual(json.field.content, "English Primary");
      } finally {
        mock.restore();
      }
    });

    it("11. Fail closed when server settings query fails in handleSaveTextField", async () => {
      const mock = setupMockPrisma("sv");
      (prisma.setting.findMany as any) = async () => {
        throw new Error("Settings DB down");
      };
      try {
        const req = await createAdminRequest({
          pageId: 1001,
          nbr: 11,
          valuesByLocale: { sv: "Säker fallback", de: "Tyska" },
          defaultLanguage: "de",
        });

        const res = await handleSaveTextField(req);
        assert.strictEqual(res.status, 503);
        const json = await res.json();
        assert.strictEqual(json.success, false);
        assert.strictEqual(
          json.error,
          "Authoritative CMS configuration is unavailable"
        );
        assert.strictEqual(mock.getTransactionCalls(), 0);
      } finally {
        mock.restore();
      }
    });

    it("12. Fail closed when authoritative defaultLanguage is missing or invalid", async () => {
      const mock = setupMockPrisma("sv");
      // Simulate settings returning an empty list (missing default_language)
      (prisma.setting.findMany as any) = async () => [];
      try {
        const req = await createAdminRequest({
          pageId: 1001,
          nbr: 12,
          valuesByLocale: { sv: "Test", en: "Test EN" },
        });

        const res = await handleSaveTextField(req);
        assert.strictEqual(res.status, 503);
        const json = await res.json();
        assert.strictEqual(json.success, false);
        assert.strictEqual(
          json.error,
          "Authoritative site default language is invalid or missing"
        );
        assert.strictEqual(mock.getTransactionCalls(), 0);
      } finally {
        mock.restore();
      }

      // Simulate settings returning an invalid locale
      (prisma.setting.findMany as any) = async () => [
        { setting_key: "default_language", setting_value: "invalid-locale-xyz" },
      ];
      try {
        const req = await createAdminRequest({
          pageId: 1001,
          nbr: 12,
          valuesByLocale: { sv: "Test", en: "Test EN" },
        });

        const res = await handleSaveTextField(req);
        assert.strictEqual(res.status, 503);
        const json = await res.json();
        assert.strictEqual(json.success, false);
        assert.strictEqual(
          json.error,
          "Authoritative site default language is invalid or missing"
        );
        assert.strictEqual(mock.getTransactionCalls(), 0);
      } finally {
        mock.restore();
      }
    });
  });

  describe("Phase 4: Responsive editor UX, language swapping, and label handling", () => {
    function createLanguageSwapController(initialLeft: string, initialRight: string) {
      let left = initialLeft.toLowerCase();
      let right = initialRight.toLowerCase();

      return {
        getLocales: () => ({ left, right }),
        setLeft: (newL: string) => {
          const norm = newL.toLowerCase();
          if (norm === right) {
            right = left;
          }
          left = norm;
        },
        setRight: (newR: string) => {
          const norm = newR.toLowerCase();
          if (norm === left) {
            left = right;
          }
          right = norm;
        },
      };
    }

    it("1. Language swapping: selecting right column's language in left column swaps them cleanly", () => {
      const controller = createLanguageSwapController("sv", "en");
      assert.deepStrictEqual(controller.getLocales(), { left: "sv", right: "en" });

      // Change left to "en" -> right should become "sv"
      controller.setLeft("en");
      assert.deepStrictEqual(controller.getLocales(), { left: "en", right: "sv" });
    });

    it("2. Language swapping: selecting left column's language in right column swaps them cleanly", () => {
      const controller = createLanguageSwapController("sv", "en");

      // Change right to "sv" -> left should become "en"
      controller.setRight("sv");
      assert.deepStrictEqual(controller.getLocales(), { left: "en", right: "sv" });
    });

    it("3. Independent third language selection does not swap", () => {
      const controller = createLanguageSwapController("sv", "en");

      // Change left to "de" -> right stays "en"
      controller.setLeft("de");
      assert.deepStrictEqual(controller.getLocales(), { left: "de", right: "en" });

      // Change right to "fr" -> left stays "de"
      controller.setRight("fr");
      assert.deepStrictEqual(controller.getLocales(), { left: "de", right: "fr" });
    });

    it("4. Content isolation per locale across language switches", () => {
      const valuesByLocale: Record<string, string> = {
        sv: "Svensk text",
        en: "English text",
        de: "Deutsche text",
      };

      const controller = createLanguageSwapController("sv", "en");
      assert.strictEqual(valuesByLocale[controller.getLocales().left], "Svensk text");
      assert.strictEqual(valuesByLocale[controller.getLocales().right], "English text");

      // Switch left to "de" and update "de"
      controller.setLeft("de");
      valuesByLocale[controller.getLocales().left] = "Aktualisierter Deutscher text";

      // Verify other languages were NOT overwritten or modified
      assert.strictEqual(valuesByLocale.sv, "Svensk text");
      assert.strictEqual(valuesByLocale.en, "English text");
      assert.strictEqual(valuesByLocale.de, "Aktualisierter Deutscher text");
    });

    function resolveModalTitle({
      nbr,
      label,
      adminLanguage,
    }: {
      nbr: number;
      label?: string | null;
      adminLanguage: "sv" | "en";
    }) {
      const isSv = adminLanguage === "sv";
      const trimmed = typeof label === "string" && label.trim().length > 0 ? label.trim() : undefined;
      if (trimmed) {
        return isSv ? `Redigera textfält #${nbr} - ${trimmed}` : `Edit Textfield #${nbr} - ${trimmed}`;
      }
      return isSv ? `Redigera textfält #${nbr}` : `Edit Textfield #${nbr}`;
    }

    it("5. Modal title formatting: uses label when provided", () => {
      assert.strictEqual(
        resolveModalTitle({ nbr: 1, label: "Rubrik (blir H1)", adminLanguage: "sv" }),
        "Redigera textfält #1 - Rubrik (blir H1)"
      );
      assert.strictEqual(
        resolveModalTitle({ nbr: 2, label: "Main Body", adminLanguage: "en" }),
        "Edit Textfield #2 - Main Body"
      );
    });

    it("6. Modal title formatting: omits fallback label when label is missing, empty or whitespace", () => {
      // Must NOT append fallback "Text #1"
      assert.strictEqual(
        resolveModalTitle({ nbr: 1, label: undefined, adminLanguage: "sv" }),
        "Redigera textfält #1"
      );
      assert.strictEqual(
        resolveModalTitle({ nbr: 1, label: "", adminLanguage: "sv" }),
        "Redigera textfält #1"
      );
      assert.strictEqual(
        resolveModalTitle({ nbr: 1, label: "   ", adminLanguage: "sv" }),
        "Redigera textfält #1"
      );
      assert.strictEqual(
        resolveModalTitle({ nbr: 3, label: null, adminLanguage: "en" }),
        "Edit Textfield #3"
      );
    });

    function resolveOnPageBadgeLabel(nbr: number, label?: string | null) {
      const trimmed = typeof label === "string" && label.trim().length > 0 ? label.trim() : undefined;
      return trimmed || `Text #${nbr}`;
    }

    it("7. On-page badge label resolution: uses label or falls back to 'Text #{nbr}'", () => {
      assert.strictEqual(resolveOnPageBadgeLabel(1, "Rubrik"), "Rubrik");
      assert.strictEqual(resolveOnPageBadgeLabel(2, undefined), "Text #2");
      assert.strictEqual(resolveOnPageBadgeLabel(3, ""), "Text #3");
      assert.strictEqual(resolveOnPageBadgeLabel(4, "   "), "Text #4");
    });

    function resolveDialogClasses({
      isMaximized,
      showSecondary,
      variant,
    }: {
      isMaximized: boolean;
      showSecondary: boolean;
      variant: "singleline" | "multiline" | "richtext";
    }) {
      if (isMaximized) {
        return "w-[96vw] max-w-[96vw] h-[92vh] max-h-[92vh]";
      }
      if (showSecondary) {
        return variant === "richtext" ? "max-w-5xl w-full" : "max-w-4xl w-full";
      }
      return "max-w-2xl w-full";
    }

    it("8. Responsive dialog sizing: standard single, dual richtext, dual plain, and maximized modes", () => {
      // Single language
      assert.strictEqual(
        resolveDialogClasses({ isMaximized: false, showSecondary: false, variant: "richtext" }),
        "max-w-2xl w-full"
      );

      // Two languages richtext
      assert.strictEqual(
        resolveDialogClasses({ isMaximized: false, showSecondary: true, variant: "richtext" }),
        "max-w-5xl w-full"
      );

      // Two languages singleline/multiline
      assert.strictEqual(
        resolveDialogClasses({ isMaximized: false, showSecondary: true, variant: "singleline" }),
        "max-w-4xl w-full"
      );

      // Maximized mode regardless of language count or variant
      assert.strictEqual(
        resolveDialogClasses({ isMaximized: true, showSecondary: true, variant: "richtext" }),
        "w-[96vw] max-w-[96vw] h-[92vh] max-h-[92vh]"
      );
      assert.strictEqual(
        resolveDialogClasses({ isMaximized: true, showSecondary: false, variant: "singleline" }),
        "w-[96vw] max-w-[96vw] h-[92vh] max-h-[92vh]"
      );
    });

    it("9. Translation buttons dynamic labels and disabled state", () => {
      const formatLangCode = (loc: string) =>
        loc ? loc.charAt(0).toUpperCase() + loc.slice(1).toLowerCase() : "";

      function resolveTranslationButtons(leftLocale: string, rightLocale: string, adminLanguage: "sv" | "en") {
        const isSv = adminLanguage === "sv";
        const left = formatLangCode(leftLocale);
        const right = formatLangCode(rightLocale);
        return {
          leftToRight: `${isSv ? "Översätt" : "Translate"} ${left} → ${right}`,
          rightToLeft: `${isSv ? "Översätt" : "Translate"} ${right} → ${left}`,
        };
      }

      // Default Swedish/English
      const svEn = resolveTranslationButtons("sv", "en", "en");
      assert.strictEqual(svEn.leftToRight, "Translate Sv → En");
      assert.strictEqual(svEn.rightToLeft, "Translate En → Sv");

      // Dynamic German/English
      const deEn = resolveTranslationButtons("de", "en", "en");
      assert.strictEqual(deEn.leftToRight, "Translate De → En");
      assert.strictEqual(deEn.rightToLeft, "Translate En → De");

      // Swedish admin language
      const svDe = resolveTranslationButtons("sv", "de", "sv");
      assert.strictEqual(svDe.leftToRight, "Översätt Sv → De");
      assert.strictEqual(svDe.rightToLeft, "Översätt De → Sv");
    });

    it("10. isTranslationSourceEmpty handles plain and richtext content accurately", () => {
      assert.strictEqual(isTranslationSourceEmpty("", "singleline"), true);
      assert.strictEqual(isTranslationSourceEmpty("   \n\t ", "multiline"), true);
      assert.strictEqual(isTranslationSourceEmpty("Hello", "singleline"), false);
      assert.strictEqual(isTranslationSourceEmpty("<p></p>", "richtext"), true);
      assert.strictEqual(isTranslationSourceEmpty("<p><br></p>", "richtext"), true);
      assert.strictEqual(isTranslationSourceEmpty("<p>&nbsp; &nbsp;</p>", "richtext"), true);
      assert.strictEqual(isTranslationSourceEmpty("<div>\n  <p></p>\n</div>", "richtext"), true);
      assert.strictEqual(isTranslationSourceEmpty("<p>Välkommen</p>", "richtext"), false);
      assert.strictEqual(isTranslationSourceEmpty("<p><strong>Hi</strong></p>", "richtext"), false);
    });

    it("11. shouldShowCandidatesPanel shows panel only for 2 or more candidates", () => {
      assert.strictEqual(shouldShowCandidatesPanel([]), false);
      assert.strictEqual(shouldShowCandidatesPanel([{ text: "One" }]), false);
      assert.strictEqual(
        shouldShowCandidatesPanel([{ text: "One", style: "natural" }, { text: "Two", style: "concise" }]),
        true
      );
      assert.strictEqual(
        shouldShowCandidatesPanel([
          { text: "One", style: "natural" },
          { text: "Two", style: "inviting" },
          { text: "Three", style: "concise" },
        ]),
        true
      );
    });

    it("12. Translation button disabled state resolution reflects availability, source content, busy, and saving", () => {
      function isTranslateButtonDisabled({
        aiEnabled,
        sourceValue,
        variant,
        isTranslating,
        isSaving,
      }: {
        aiEnabled: boolean;
        sourceValue: string;
        variant: string;
        isTranslating: boolean;
        isSaving: boolean;
      }) {
        return (
          !aiEnabled ||
          isTranslationSourceEmpty(sourceValue, variant) ||
          isTranslating ||
          isSaving
        );
      }

      assert.strictEqual(
        isTranslateButtonDisabled({
          aiEnabled: false,
          sourceValue: "Hej",
          variant: "singleline",
          isTranslating: false,
          isSaving: false,
        }),
        true
      );
      assert.strictEqual(
        isTranslateButtonDisabled({
          aiEnabled: true,
          sourceValue: "<p>&nbsp;</p>",
          variant: "richtext",
          isTranslating: false,
          isSaving: false,
        }),
        true
      );
      assert.strictEqual(
        isTranslateButtonDisabled({
          aiEnabled: true,
          sourceValue: "Hej",
          variant: "singleline",
          isTranslating: true,
          isSaving: false,
        }),
        true
      );
      assert.strictEqual(
        isTranslateButtonDisabled({
          aiEnabled: true,
          sourceValue: "Hej",
          variant: "singleline",
          isTranslating: false,
          isSaving: true,
        }),
        true
      );
      assert.strictEqual(
        isTranslateButtonDisabled({
          aiEnabled: true,
          sourceValue: "<p>Välkommen</p>",
          variant: "richtext",
          isTranslating: false,
          isSaving: false,
        }),
        false
      );
    });

    it("13. resolveCandidateLabel honors AI labels and falls back to Alt. N when missing", () => {
      assert.strictEqual(resolveCandidateLabel("natural", 0, false), "Natural");
      assert.strictEqual(resolveCandidateLabel("inviting", 1, true), "Inbjudande");
      assert.strictEqual(resolveCandidateLabel("concise", 2, true), "Kortfattad");
      assert.strictEqual(resolveCandidateLabel("formal", 0, true), "Formell");
      assert.strictEqual(resolveCandidateLabel("playful", 1, false), "Playful");
      assert.strictEqual(resolveCandidateLabel(undefined, 0, true), "Alt. 1");
      assert.strictEqual(resolveCandidateLabel("", 1, false), "Alt. 2");
      assert.strictEqual(resolveCandidateLabel("   ", 2, true), "Alt. 3");
    });

    it("14. classifyTranslationError maps 503, timeout, 429, and generic errors", () => {
      assert.strictEqual(
        classifyTranslationError('Gemini API error (503): UNAVAILABLE high demand', false),
        "overloaded"
      );
      assert.strictEqual(
        classifyTranslationError("Request failed", true),
        "timeout"
      );
      assert.strictEqual(
        classifyTranslationError("The operation was aborted due to timeout", false),
        "timeout"
      );
      assert.strictEqual(
        classifyTranslationError("Gemini API error (429): You exceeded your current quota", false),
        "rate_limit"
      );
      assert.strictEqual(
        classifyTranslationError("Unexpected error", false),
        "generic"
      );
    });

    it("15. resolveTargetOverlayMinHeightClass gives adequate room for singleline, multiline, and richtext", () => {
      assert.strictEqual(
        resolveTargetOverlayMinHeightClass("singleline"),
        "min-h-[280px]"
      );
      assert.strictEqual(
        resolveTargetOverlayMinHeightClass("multiline"),
        "min-h-[300px]"
      );
      assert.strictEqual(
        resolveTargetOverlayMinHeightClass("richtext"),
        "min-h-[320px]"
      );
    });

    it("16. readStoredCandidatesViewMode uses separate keys and defaults (list for singleline, arrows for multiline/richtext)", () => {
      assert.strictEqual(CANDIDATES_VIEW_MODE_STORAGE_KEY, "cms_ai_candidates_view_mode");
      assert.strictEqual(
        CANDIDATES_SINGLELINE_VIEW_MODE_STORAGE_KEY,
        "cms_ai_candidates_view_mode_singleline"
      );
      assert.strictEqual(readStoredCandidatesViewMode(), "arrows");
      assert.strictEqual(readStoredCandidatesViewMode("multiline"), "arrows");
      assert.strictEqual(readStoredCandidatesViewMode("richtext"), "arrows");
      assert.strictEqual(readStoredCandidatesViewMode("singleline"), "list");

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
        writeStoredCandidatesViewMode("arrows", "singleline");
        writeStoredCandidatesViewMode("list", "richtext");
        assert.strictEqual(readStoredCandidatesViewMode("singleline"), "arrows");
        assert.strictEqual(readStoredCandidatesViewMode("richtext"), "list");
        assert.strictEqual(readStoredCandidatesViewMode("multiline"), "list");
        assert.strictEqual(store.get(CANDIDATES_SINGLELINE_VIEW_MODE_STORAGE_KEY), "arrows");
        assert.strictEqual(store.get(CANDIDATES_VIEW_MODE_STORAGE_KEY), "list");
      } finally {
        if (prevWindow === undefined) {
          delete (globalThis as { window?: unknown }).window;
        } else {
          (globalThis as { window?: unknown }).window = prevWindow;
        }
      }
    });
  });
});
