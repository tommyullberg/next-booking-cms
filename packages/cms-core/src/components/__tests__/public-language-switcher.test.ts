import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  buildLanguageSwitcherModel,
  formatMobileLanguageLabel,
  getMobileLanguageLabelMode,
} from "../public-language-switcher";
import { CMSPageData } from "../fields/types";
import { PageLinkMap } from "../rich-text/link-types";

function makePage(overrides?: Partial<CMSPageData>): CMSPageData {
  return {
    id: 1006,
    template_name: "article",
    page_title: "Om oss",
    slug: "om-oss",
    slug_mode: "separate",
    status: "PUBLISHED",
    active_languages: ["sv", "en"],
    page_fields: [],
    translations: [
      { locale: "sv", page_title: "Om oss", slug: "om-oss" },
      { locale: "en", page_title: "About", slug: "about" },
    ],
    language_context: {
      currentLocale: "sv",
      defaultLanguage: "sv",
      urlPrefixMode: "without-prefix",
      siteActiveLanguages: ["sv", "en", "de"],
      switcherSettings: {
        unavailablePageBehavior: "hide",
        showWhenSinglePageLanguage: false,
      },
    },
    ...overrides,
  };
}

describe("PublicLanguageSwitcher - buildLanguageSwitcherModel", () => {
  it("never renders when only 1 site language is globally active, even with single-page toggle enabled", () => {
    const model = buildLanguageSwitcherModel({
      page: makePage({
        active_languages: ["sv"],
        language_context: {
          currentLocale: "sv",
          defaultLanguage: "sv",
          urlPrefixMode: "with-prefix",
          siteActiveLanguages: ["sv"],
          switcherSettings: {
            unavailablePageBehavior: "home-fallback",
            showWhenSinglePageLanguage: true,
          },
        },
      }),
    });

    assert.strictEqual(model.shouldRender, false);
    assert.strictEqual(model.options.length, 0);
  });

  it("renders all active page languages with canonical URLs for without-prefix and with-prefix", () => {
    const withoutPrefix = buildLanguageSwitcherModel({
      page: makePage({
        active_languages: ["sv", "en", "de"],
        translations: [
          { locale: "sv", page_title: "Om oss", slug: "om-oss" },
          { locale: "en", page_title: "About", slug: "about" },
          { locale: "de", page_title: "Über uns", slug: "ueber-uns" },
        ],
      }),
    });

    assert.strictEqual(withoutPrefix.shouldRender, true);
    assert.strictEqual(withoutPrefix.options.length, 3);
    assert.deepStrictEqual(
      withoutPrefix.options.map((o) => ({
        locale: o.locale,
        nativeName: o.nativeName,
        href: o.href,
        isCurrent: o.isCurrent,
      })),
      [
        { locale: "sv", nativeName: "Svenska", href: "/om-oss", isCurrent: true },
        { locale: "en", nativeName: "English", href: "/en/about", isCurrent: false },
        { locale: "de", nativeName: "Deutsch", href: "/de/ueber-uns", isCurrent: false },
      ]
    );

    const withPrefix = buildLanguageSwitcherModel({
      page: makePage({
        active_languages: ["sv", "en"],
        language_context: {
          currentLocale: "en",
          defaultLanguage: "en",
          urlPrefixMode: "with-prefix",
          siteActiveLanguages: ["sv", "en"],
          switcherSettings: {
            unavailablePageBehavior: "hide",
            showWhenSinglePageLanguage: false,
          },
        },
      }),
    });

    assert.deepStrictEqual(
      withPrefix.options.map((o) => ({ locale: o.locale, href: o.href, isCurrent: o.isCurrent })),
      [
        { locale: "sv", href: "/sv/om-oss", isCurrent: false },
        { locale: "en", href: "/en/about", isCurrent: true },
      ]
    );
  });

  it("hides unavailable languages and respects showWhenSinglePageLanguage when only 1 page language remains", () => {
    const hidden = buildLanguageSwitcherModel({
      page: makePage({
        active_languages: ["sv"],
      }),
    });
    assert.strictEqual(hidden.shouldRender, false);
    assert.strictEqual(hidden.isSingleOption, true);
    assert.strictEqual(hidden.options.length, 1);

    const keptVisible = buildLanguageSwitcherModel({
      page: makePage({
        active_languages: ["sv"],
        language_context: {
          currentLocale: "sv",
          defaultLanguage: "sv",
          urlPrefixMode: "without-prefix",
          siteActiveLanguages: ["sv", "en", "de"],
          switcherSettings: {
            unavailablePageBehavior: "hide",
            showWhenSinglePageLanguage: true,
          },
        },
      }),
    });
    assert.strictEqual(keptVisible.shouldRender, true);
    assert.strictEqual(keptVisible.isSingleOption, true);
    assert.ok(keptVisible.singleOptionTooltip?.includes("Svenska"));
  });

  it("links unavailable languages to homepage with localized tooltip in home-fallback mode and skips dead locales", () => {
    const pageLinkMap: PageLinkMap = {
      1001: {
        id: 1001,
        slug: "/",
        slug_mode: "same",
        active_languages: ["sv", "en", "de"],
        status: "PUBLISHED",
        page_title: "Start",
      },
    };

    const model = buildLanguageSwitcherModel({
      page: makePage({
        active_languages: ["sv", "en"],
        language_context: {
          currentLocale: "sv",
          defaultLanguage: "sv",
          urlPrefixMode: "without-prefix",
          siteActiveLanguages: ["sv", "en", "de", "fi"],
          switcherSettings: {
            unavailablePageBehavior: "home-fallback",
            showWhenSinglePageLanguage: false,
          },
        },
      }),
      pageLinkMap,
    });

    assert.strictEqual(model.shouldRender, true);
    // "fi" is omitted because homepage (1001) does not have "fi" active in pageLinkMap.
    assert.deepStrictEqual(
      model.options.map((o) => ({
        locale: o.locale,
        href: o.href,
        isHomeFallback: o.isHomeFallback,
      })),
      [
        { locale: "sv", href: "/om-oss", isHomeFallback: false },
        { locale: "en", href: "/en/about", isHomeFallback: false },
        { locale: "de", href: "/de", isHomeFallback: true },
      ]
    );
    assert.ok(model.options[2].tooltip?.includes("Deutsch"));
    assert.ok(model.options[2].tooltip?.includes("startsidan"));
  });

  it("compacts mobile button labels by option count (full, 3-char, 2-char, flag-only)", () => {
    assert.strictEqual(getMobileLanguageLabelMode(1), "full");
    assert.strictEqual(getMobileLanguageLabelMode(2), "full");
    assert.strictEqual(getMobileLanguageLabelMode(3), "3-char");
    assert.strictEqual(getMobileLanguageLabelMode(4), "2-char");
    assert.strictEqual(getMobileLanguageLabelMode(5), "flag-only");
    assert.strictEqual(getMobileLanguageLabelMode(6), "flag-only");

    const sample = { nativeName: "Svenska", shortLabel: "SV" };
    assert.strictEqual(formatMobileLanguageLabel(sample, "full"), "Svenska");
    assert.strictEqual(formatMobileLanguageLabel(sample, "3-char"), "Sve");
    assert.strictEqual(formatMobileLanguageLabel(sample, "2-char"), "SV");
    assert.strictEqual(formatMobileLanguageLabel(sample, "flag-only"), null);
  });
});
