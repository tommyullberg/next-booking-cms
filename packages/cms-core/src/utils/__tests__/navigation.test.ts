import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  buildLocalizedNavigationSections,
  getNavigationUiCopy,
  resolveLocalizedPageTitle,
  type NavigationPageEntity,
  type NavigationSectionInput,
} from "../navigation";

const basePages: NavigationPageEntity[] = [
  {
    id: 1001,
    page_title: "Startsida",
    link_description: null,
    slug: "/",
    slug_mode: "separate",
    active_languages: ["sv", "en"],
    translations: [{ locale: "en", page_title: "Home", slug: "/" }],
    status: "PUBLISHED",
  },
  {
    id: 1002,
    page_title: "Boenden",
    link_description: null,
    slug: "boenden",
    slug_mode: "separate",
    active_languages: ["sv", "en"],
    translations: [
      {
        locale: "en",
        page_title: "Accommodations",
        link_description: "Stays",
        slug: "accommodations",
      },
    ],
    status: "PUBLISHED",
  },
  {
    id: 1003,
    page_title: "Strandvillan",
    link_description: "   ",
    slug: "boenden/strandvillan",
    slug_mode: "separate",
    active_languages: ["sv", "en"],
    translations: [
      {
        locale: "en",
        page_title: "Beach Villa",
        link_description: "  ",
        slug: "accommodations/beach-villa",
      },
    ],
    status: "PUBLISHED",
  },
  {
    id: 1004,
    page_title: "Svensk stuga",
    link_description: "Svensk stuga",
    slug: "boenden/svensk-stuga",
    slug_mode: "separate",
    active_languages: ["sv"],
    translations: [],
    status: "PUBLISHED",
  },
  {
    id: 1005,
    page_title: "Strandhaus",
    link_description: "Strandhaus",
    slug: "boenden/strandhaus",
    slug_mode: "separate",
    active_languages: ["de"],
    translations: [
      {
        locale: "de",
        page_title: "Strandhaus DE",
        link_description: "Strandhaus DE",
        slug: "unterkuenfte/strandhaus",
      },
    ],
    status: "PUBLISHED",
  },
  {
    id: 1006,
    page_title: "Nyheter",
    link_description: null,
    slug: "nyheter",
    slug_mode: "separate",
    active_languages: ["sv"],
    translations: [],
    status: "PUBLISHED",
  },
  {
    id: 1007,
    page_title: "Utkast",
    link_description: "Utkast",
    slug: "boenden/utkast",
    slug_mode: "separate",
    active_languages: ["sv", "en"],
    translations: [
      {
        locale: "en",
        page_title: "Draft Page",
        link_description: "Draft Page",
        slug: "accommodations/draft",
      },
    ],
    status: "NEW",
  },
  {
    id: 1008,
    page_title: "Kontakt DE",
    link_description: null,
    slug: "kontakt",
    slug_mode: "separate",
    active_languages: ["de"],
    translations: [
      {
        locale: "de",
        page_title: "Kontaktieren Sie uns",
        slug: "kontakt-de",
      },
    ],
    status: "PUBLISHED",
  },
];

const baseSections: NavigationSectionInput[] = [
  {
    id: "sec-root",
    name: "Hem",
    translations: { en: "Home", de: "Start" },
    start_page_id: 1001,
    is_visible: true,
    menu_items: [],
  },
  {
    id: "sec-boenden",
    name: "Boenden",
    translations: { en: "Accommodations", de: "Unterkünfte" },
    start_page_id: 1002,
    is_visible: true,
    menu_items: [
      { id: 1003, link_description: "Strandvillan meny" },
      { id: 1004, link_description: "Svensk stuga" },
      { id: 1005, link_description: "Strandhaus" },
      { id: 1007, link_description: "Utkast" },
    ],
  },
  {
    id: "sec-untranslated",
    name: "Nyheter",
    translations: {},
    start_page_id: 1006,
    is_visible: true,
    menu_items: [],
  },
  {
    id: "sec-de-only",
    name: "Kontakt",
    translations: { de: "Kontakt" },
    start_page_id: 1008,
    is_visible: true,
    menu_items: [],
  },
];

describe("buildLocalizedNavigationSections", () => {
  it("translates root section, child sections, labels, and URLs for secondary locale", () => {
    const result = buildLocalizedNavigationSections({
      sections: baseSections,
      pages: basePages,
      locale: "en",
      defaultLanguage: "sv",
      urlPrefixMode: "without-prefix",
      siteActiveLanguages: ["sv", "en", "de"],
      navigationSettings: {
        showUntranslatedSections: false,
        showUntranslatedSubpages: false,
      },
      isAdmin: false,
      isPageVisible: (p) => p.status === "PUBLISHED",
    });

    assert.deepEqual(
      result.map((s) => s.id),
      ["sec-root", "sec-boenden"]
    );

    const root = result[0];
    assert.equal(root.name, "Home");
    assert.equal(root.start_page_url, "/en");
    assert.equal(root.fallback_locale, null);

    const stays = result[1];
    assert.equal(stays.name, "Accommodations");
    assert.equal(stays.start_page_url, "/en/accommodations");
    assert.equal(stays.fallback_locale, null);
    assert.equal(stays.items.length, 1);
    assert.equal(stays.items[0].id, 1003);
    assert.equal(stays.items[0].label, "Beach Villa");
    assert.equal(stays.items[0].url, "/en/accommodations/beach-villa");
    assert.equal(stays.items[0].locale, "en");
    assert.equal(stays.items[0].fallback_locale, null);
  });

  it("uses default-language menu title override and whitespace fallback cleanly", () => {
    const result = buildLocalizedNavigationSections({
      sections: baseSections,
      pages: basePages,
      locale: "sv",
      defaultLanguage: "sv",
      urlPrefixMode: "without-prefix",
      siteActiveLanguages: ["sv", "en", "de"],
      navigationSettings: {
        showUntranslatedSections: false,
        showUntranslatedSubpages: false,
      },
      isAdmin: false,
      isPageVisible: (p) => p.status === "PUBLISHED",
    });

    const stays = result.find((s) => s.id === "sec-boenden");
    assert.ok(stays);
    assert.equal(stays.name, "Boenden");
    assert.equal(stays.start_page_url, "/boenden");
    assert.equal(stays.items[0].label, "Strandvillan meny");

    const noOverrideResult = buildLocalizedNavigationSections({
      sections: [
        {
          ...baseSections[1],
          menu_items: [{ id: 1003, link_description: "   " }],
        },
      ],
      pages: basePages,
      locale: "sv",
      defaultLanguage: "sv",
      urlPrefixMode: "without-prefix",
      siteActiveLanguages: ["sv", "en"],
      isPageVisible: (p) => p.status === "PUBLISHED",
    });
    assert.equal(noOverrideResult[0].items[0].label, "Strandvillan");
  });

  it("keeps untranslated sections and subpages visible with fallback locale when enabled", () => {
    const result = buildLocalizedNavigationSections({
      sections: baseSections,
      pages: basePages,
      locale: "en",
      defaultLanguage: "sv",
      urlPrefixMode: "without-prefix",
      siteActiveLanguages: ["sv", "en", "de"],
      navigationSettings: {
        showUntranslatedSections: true,
        showUntranslatedSubpages: true,
      },
      isAdmin: false,
      isPageVisible: (p) => p.status === "PUBLISHED",
    });

    assert.deepEqual(
      result.map((s) => s.id),
      ["sec-root", "sec-boenden", "sec-untranslated", "sec-de-only"]
    );

    const news = result.find((s) => s.id === "sec-untranslated");
    assert.ok(news);
    assert.equal(news.name, "Nyheter");
    assert.equal(news.start_page_url, "/nyheter");
    assert.equal(news.fallback_locale, "sv");

    const deOnly = result.find((s) => s.id === "sec-de-only");
    assert.ok(deOnly);
    assert.equal(deOnly.start_page_url, "/de/kontakt-de");
    assert.equal(deOnly.fallback_locale, "de");

    const stays = result.find((s) => s.id === "sec-boenden");
    assert.ok(stays);
    assert.deepEqual(
      stays.items.map((i) => ({
        id: i.id,
        url: i.url,
        label: i.label,
        fallback: i.fallback_locale,
      })),
      [
        {
          id: 1003,
          url: "/en/accommodations/beach-villa",
          label: "Beach Villa",
          fallback: null,
        },
        {
          id: 1004,
          url: "/boenden/svensk-stuga",
          label: "Svensk stuga",
          fallback: "sv",
        },
        {
          id: 1005,
          url: "/de/unterkuenfte/strandhaus",
          label: "Strandhaus DE",
          fallback: "de",
        },
      ]
    );
  });

  it("exposes unpublished pages to admins only", () => {
    const visitor = buildLocalizedNavigationSections({
      sections: baseSections,
      pages: basePages,
      locale: "en",
      defaultLanguage: "sv",
      urlPrefixMode: "without-prefix",
      siteActiveLanguages: ["sv", "en"],
      isAdmin: false,
      isPageVisible: (p) => p.status === "PUBLISHED",
    });
    const admin = buildLocalizedNavigationSections({
      sections: baseSections,
      pages: basePages,
      locale: "en",
      defaultLanguage: "sv",
      urlPrefixMode: "without-prefix",
      siteActiveLanguages: ["sv", "en"],
      isAdmin: true,
      isPageVisible: (p) => p.status === "PUBLISHED",
    });

    assert.equal(
      visitor.find((s) => s.id === "sec-boenden")?.items.some((i) => i.id === 1007),
      false
    );
    assert.equal(
      admin.find((s) => s.id === "sec-boenden")?.items.some((i) => i.id === 1007),
      true
    );
  });

  it("resolves localized page titles and navigation UI copy", () => {
    const title = resolveLocalizedPageTitle({
      page_title: "Boenden",
      current_locale: "en",
      language_context: {
        currentLocale: "en",
        defaultLanguage: "sv",
        urlPrefixMode: "without-prefix",
        siteActiveLanguages: ["sv", "en"],
        switcherSettings: {
          unavailablePageBehavior: "hide",
          showWhenSinglePageLanguage: false,
        },
      },
      translations: [{ locale: "en", page_title: "Accommodations" }],
    });
    assert.equal(title, "Accommodations");
    assert.equal(getNavigationUiCopy("sv").menuButtonLabel, "Meny");
    assert.equal(getNavigationUiCopy("en").menuButtonLabel, "Menu");
    assert.equal(
      getNavigationUiCopy("sv").fallbackLanguageTooltip("Svenska"),
      "Öppnas på Svenska"
    );
    assert.equal(
      getNavigationUiCopy("fr").menuButtonLabel,
      "Menu"
    );
  });
});
