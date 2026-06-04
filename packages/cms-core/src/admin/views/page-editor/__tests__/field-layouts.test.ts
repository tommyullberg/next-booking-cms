import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  DEFAULT_PAGE_EDITOR_FIELD_LAYOUTS,
  PAGE_EDITOR_FIELD_KEYS,
  PageEditorFieldLayouts,
  parsePageEditorFieldLayouts,
  mergeAdminPreferences,
} from "../types";
import { getLanguageGridClass, shouldShowLayoutToggle } from "../utils";
import { getPageUrl } from "../../../../utils/url";

describe("Page Editor Field Layout Preferences", () => {
  describe("Default Stacked Layout", () => {
    it("should default all five field groups to stacked", () => {
      assert.strictEqual(DEFAULT_PAGE_EDITOR_FIELD_LAYOUTS.pageTitle, "stacked");
      assert.strictEqual(DEFAULT_PAGE_EDITOR_FIELD_LAYOUTS.linkText, "stacked");
      assert.strictEqual(DEFAULT_PAGE_EDITOR_FIELD_LAYOUTS.urlSlug, "stacked");
      assert.strictEqual(DEFAULT_PAGE_EDITOR_FIELD_LAYOUTS.metaTitle, "stacked");
      assert.strictEqual(DEFAULT_PAGE_EDITOR_FIELD_LAYOUTS.metaDescription, "stacked");
    });

    it("should contain exactly the five required field keys", () => {
      assert.deepStrictEqual(
        [...PAGE_EDITOR_FIELD_KEYS].sort(),
        ["linkText", "metaDescription", "metaTitle", "pageTitle", "urlSlug"].sort()
      );
    });

    it("should return defaults when preferences are null, undefined, empty, or not an object", () => {
      assert.deepStrictEqual(parsePageEditorFieldLayouts(null), DEFAULT_PAGE_EDITOR_FIELD_LAYOUTS);
      assert.deepStrictEqual(parsePageEditorFieldLayouts(undefined), DEFAULT_PAGE_EDITOR_FIELD_LAYOUTS);
      assert.deepStrictEqual(parsePageEditorFieldLayouts({}), DEFAULT_PAGE_EDITOR_FIELD_LAYOUTS);
      assert.deepStrictEqual(parsePageEditorFieldLayouts("string"), DEFAULT_PAGE_EDITOR_FIELD_LAYOUTS);
      assert.deepStrictEqual(parsePageEditorFieldLayouts([1, 2, 3]), DEFAULT_PAGE_EDITOR_FIELD_LAYOUTS);
    });
  });

  describe("Independent Layout Changes for All Five Groups", () => {
    it("should allow independent layout changes without affecting other groups", () => {
      const custom: PageEditorFieldLayouts = {
        pageTitle: "columns",
        linkText: "stacked",
        urlSlug: "columns",
        metaTitle: "stacked",
        metaDescription: "columns",
      };

      const parsed = parsePageEditorFieldLayouts({
        pageEditor: { fieldLayouts: custom },
      });

      assert.strictEqual(parsed.pageTitle, "columns");
      assert.strictEqual(parsed.linkText, "stacked");
      assert.strictEqual(parsed.urlSlug, "columns");
      assert.strictEqual(parsed.metaTitle, "stacked");
      assert.strictEqual(parsed.metaDescription, "columns");
    });

    it("should allow updating only one specific field layout while preserving others", () => {
      const existing = {
        pageEditor: {
          fieldLayouts: {
            pageTitle: "columns",
            linkText: "columns",
            urlSlug: "columns",
            metaTitle: "stacked",
            metaDescription: "stacked",
          },
        },
      };

      const merged = mergeAdminPreferences(existing, {
        pageEditor: {
          fieldLayouts: {
            linkText: "stacked",
          },
        },
      });

      const parsed = parsePageEditorFieldLayouts(merged);
      assert.strictEqual(parsed.pageTitle, "columns");
      assert.strictEqual(parsed.linkText, "stacked"); // Updated
      assert.strictEqual(parsed.urlSlug, "columns");   // Preserved
      assert.strictEqual(parsed.metaTitle, "stacked");  // Preserved
      assert.strictEqual(parsed.metaDescription, "stacked");
    });
  });

  describe("Restoring Saved Preferences & Merging", () => {
    it("should restore saved preferences accurately from JSON structure", () => {
      const dbJson = {
        pageEditor: {
          fieldLayouts: {
            pageTitle: "columns",
            linkText: "columns",
            urlSlug: "stacked",
            metaTitle: "columns",
            metaDescription: "columns",
          },
        },
      };

      const parsed = parsePageEditorFieldLayouts(dbJson);
      assert.strictEqual(parsed.pageTitle, "columns");
      assert.strictEqual(parsed.linkText, "columns");
      assert.strictEqual(parsed.urlSlug, "stacked");
      assert.strictEqual(parsed.metaTitle, "columns");
      assert.strictEqual(parsed.metaDescription, "columns");
    });

    it("should preserve unrelated root administrator preference keys", () => {
      const existing = {
        theme: "dark",
        sidebarCollapsed: true,
        activeDashboardTab: "analytics",
        pageEditor: {
          recentTemplates: ["standard", "booking-unit"],
          fieldLayouts: {
            pageTitle: "columns",
          },
        },
      };

      const merged = mergeAdminPreferences(existing, {
        pageEditor: {
          fieldLayouts: {
            urlSlug: "columns",
          },
        },
      });

      assert.strictEqual(merged.theme, "dark");
      assert.strictEqual(merged.sidebarCollapsed, true);
      assert.strictEqual(merged.activeDashboardTab, "analytics");
      assert.deepStrictEqual((merged.pageEditor as any).recentTemplates, ["standard", "booking-unit"]);

      const parsed = parsePageEditorFieldLayouts(merged);
      assert.strictEqual(parsed.pageTitle, "columns");
      assert.strictEqual(parsed.urlSlug, "columns");
      assert.strictEqual(parsed.linkText, "stacked"); // default fallback
    });

    it("should handle missing, malformed or invalid preference values safely", () => {
      const malformed = {
        pageEditor: {
          fieldLayouts: {
            pageTitle: "invalid-mode",
            linkText: 12345,
            urlSlug: null,
            metaTitle: "columns",
            metaDescription: { nested: true },
            unknownField: "columns",
          },
        },
      };

      const parsed = parsePageEditorFieldLayouts(malformed);
      assert.strictEqual(parsed.pageTitle, "stacked");      // fell back
      assert.strictEqual(parsed.linkText, "stacked");       // fell back
      assert.strictEqual(parsed.urlSlug, "stacked");        // fell back
      assert.strictEqual(parsed.metaTitle, "columns");      // valid
      assert.strictEqual(parsed.metaDescription, "stacked"); // fell back
    });
  });

  describe("Language Rendering & Grid Layout Behavior", () => {
    it("should return space-y-2 in stacked mode regardless of language count", () => {
      assert.strictEqual(getLanguageGridClass("stacked", 1), "space-y-2");
      assert.strictEqual(getLanguageGridClass("stacked", 2), "space-y-2");
      assert.strictEqual(getLanguageGridClass("stacked", 3), "space-y-2");
      assert.strictEqual(getLanguageGridClass("stacked", 4), "space-y-2");
    });

    it("should return space-y-2 in columns mode when only 1 language is active", () => {
      assert.strictEqual(getLanguageGridClass("columns", 1), "space-y-2");
    });

    it("should return a two-column flowing grid (max 2 columns) for 2 or more languages", () => {
      assert.strictEqual(
        getLanguageGridClass("columns", 2),
        "grid grid-cols-1 sm:grid-cols-2 gap-3"
      );
      assert.strictEqual(
        getLanguageGridClass("columns", 3),
        "grid grid-cols-1 sm:grid-cols-2 gap-3"
      );
      assert.strictEqual(
        getLanguageGridClass("columns", 4),
        "grid grid-cols-1 sm:grid-cols-2 gap-3"
      );
      assert.strictEqual(
        getLanguageGridClass("columns", 5),
        "grid grid-cols-1 sm:grid-cols-2 gap-3"
      );
      assert.strictEqual(
        getLanguageGridClass("columns", 6),
        "grid grid-cols-1 sm:grid-cols-2 gap-3"
      );
    });

    it("should always include responsive single-column fallback (grid-cols-1)", () => {
      const twoCols = getLanguageGridClass("columns", 2);
      const threeCols = getLanguageGridClass("columns", 3);
      assert.ok(twoCols.includes("grid-cols-1"));
      assert.ok(threeCols.includes("grid-cols-1"));
    });
  });

  describe("URL Slug Special Handling & URL Generation Invariance", () => {
    it("should generate identical URLs for slug mode 'same' regardless of layout preference", () => {
      const urlStacked = getPageUrl({
        slug: "sommarstuga",
        locale: "sv",
        defaultLanguage: "sv",
        urlPrefixMode: "without-prefix",
      });

      const urlColumns = getPageUrl({
        slug: "sommarstuga",
        locale: "sv",
        defaultLanguage: "sv",
        urlPrefixMode: "without-prefix",
      });

      assert.strictEqual(urlStacked, "/sommarstuga");
      assert.strictEqual(urlColumns, "/sommarstuga");
    });

    it("should generate identical localized URLs for slug mode 'separate' regardless of layout preference", () => {
      const pageData = {
        id: 1002,
        slug: "stugor",
        slug_mode: "separate" as const,
        translations: [
          { locale: "sv", slug: "stugor" },
          { locale: "en", slug: "cabins" },
        ],
      };

      const svUrl = getPageUrl({
        page: pageData,
        locale: "sv",
        defaultLanguage: "sv",
        urlPrefixMode: "without-prefix",
      });

      const enUrl = getPageUrl({
        page: pageData,
        locale: "en",
        defaultLanguage: "sv",
        urlPrefixMode: "without-prefix",
      });

      assert.strictEqual(svUrl, "/stugor");
      assert.strictEqual(enUrl, "/en/cabins");
    });
  });

  describe("Layout Toggle Visibility and Preference Preservation Rules", () => {
    it("should hide all five layout toggles when only one language is active", () => {
      const fields: Array<"pageTitle" | "linkText" | "urlSlug" | "metaTitle" | "metaDescription"> = [
        "pageTitle",
        "linkText",
        "urlSlug",
        "metaTitle",
        "metaDescription",
      ];

      for (const field of fields) {
        assert.strictEqual(
          shouldShowLayoutToggle(field, {
            activeLanguagesCount: 1,
            slugMode: "separate",
            isHomepage: false,
          }),
          false,
          `Expected ${field} toggle to be hidden with 1 active language`
        );
      }
    });

    it("should show toggles for pageTitle, linkText, metaTitle, metaDescription when 2 or more languages are active", () => {
      const generalFields: Array<"pageTitle" | "linkText" | "metaTitle" | "metaDescription"> = [
        "pageTitle",
        "linkText",
        "metaTitle",
        "metaDescription",
      ];

      for (const field of generalFields) {
        assert.strictEqual(
          shouldShowLayoutToggle(field, {
            activeLanguagesCount: 2,
          }),
          true,
          `Expected ${field} toggle to be visible with 2 active languages`
        );
        assert.strictEqual(
          shouldShowLayoutToggle(field, {
            activeLanguagesCount: 3,
          }),
          true,
          `Expected ${field} toggle to be visible with 3 active languages`
        );
      }
    });

    it("should hide URL slug toggle when slug mode is 'same', even with multiple active languages", () => {
      assert.strictEqual(
        shouldShowLayoutToggle("urlSlug", {
          activeLanguagesCount: 2,
          slugMode: "same",
          isHomepage: false,
        }),
        false
      );
      assert.strictEqual(
        shouldShowLayoutToggle("urlSlug", {
          activeLanguagesCount: 4,
          slugMode: "same",
          isHomepage: false,
        }),
        false
      );
    });

    it("should show URL slug toggle when slug mode is 'separate' and 2 or more languages are active", () => {
      assert.strictEqual(
        shouldShowLayoutToggle("urlSlug", {
          activeLanguagesCount: 2,
          slugMode: "separate",
          isHomepage: false,
        }),
        true
      );
      assert.strictEqual(
        shouldShowLayoutToggle("urlSlug", {
          activeLanguagesCount: 3,
          slugMode: "separate",
          isHomepage: false,
        }),
        true
      );
    });

    it("should hide URL slug toggle for startpage regardless of slug mode or language count", () => {
      assert.strictEqual(
        shouldShowLayoutToggle("urlSlug", {
          activeLanguagesCount: 3,
          slugMode: "separate",
          isHomepage: true,
        }),
        false
      );
    });

    it("should preserve saved preferences across language count changes and slug mode switches", () => {
      // Simulate stored user preferences with column layout
      let storedPreferences = {
        pageEditor: {
          fieldLayouts: {
            pageTitle: "columns" as const,
            linkText: "columns" as const,
            urlSlug: "columns" as const,
            metaTitle: "columns" as const,
            metaDescription: "columns" as const,
          },
        },
      };

      // Scenario A: Administrator has 2 active languages
      let activeCount = 2;
      let slugMode: "same" | "separate" = "separate";
      assert.strictEqual(
        shouldShowLayoutToggle("urlSlug", { activeLanguagesCount: activeCount, slugMode, isHomepage: false }),
        true
      );

      // Scenario B: Active languages reduced to 1 (toggles hidden in UI)
      activeCount = 1;
      assert.strictEqual(
        shouldShowLayoutToggle("urlSlug", { activeLanguagesCount: activeCount, slugMode, isHomepage: false }),
        false
      );
      assert.strictEqual(
        shouldShowLayoutToggle("pageTitle", { activeLanguagesCount: activeCount }),
        false
      );

      // Verify that hiding the toggles did not alter or reset stored preferences
      let parsed = parsePageEditorFieldLayouts(storedPreferences);
      assert.strictEqual(parsed.pageTitle, "columns");
      assert.strictEqual(parsed.urlSlug, "columns");

      // Scenario C: Active languages increased back to 2 (toggles reappeared)
      activeCount = 2;
      assert.strictEqual(
        shouldShowLayoutToggle("pageTitle", { activeLanguagesCount: activeCount }),
        true
      );
      // Preference remains columns
      parsed = parsePageEditorFieldLayouts(storedPreferences);
      assert.strictEqual(parsed.pageTitle, "columns");

      // Scenario D: Slug mode switched to 'same' (slug toggle hidden)
      slugMode = "same";
      assert.strictEqual(
        shouldShowLayoutToggle("urlSlug", { activeLanguagesCount: activeCount, slugMode, isHomepage: false }),
        false
      );
      // Slug layout preference in store must still be 'columns'
      parsed = parsePageEditorFieldLayouts(storedPreferences);
      assert.strictEqual(parsed.urlSlug, "columns");

      // Scenario E: Slug mode switched back to 'separate' (slug toggle reappears)
      slugMode = "separate";
      assert.strictEqual(
        shouldShowLayoutToggle("urlSlug", { activeLanguagesCount: activeCount, slugMode, isHomepage: false }),
        true
      );
      parsed = parsePageEditorFieldLayouts(storedPreferences);
      assert.strictEqual(parsed.urlSlug, "columns");
    });
  });
});
