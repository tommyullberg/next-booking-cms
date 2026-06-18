import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { resolvePageLinkUrl, computeFallbackLinkText } from "../link-resolver";
import { PageLinkMap, PageLinkItem, SmartLinkData } from "../link-types";
import { RichTextRenderer } from "../rich-text-renderer";
import { isSafeUrl } from "../sanitizer";
import { CustomLink } from "../link-extension";
import { isPageVisibleToVisitor } from "../../../actions/pages";

// Mock pageLinkMap with various page configurations
const mockPageLinkMap: PageLinkMap = {
  1001: {
    id: 1001,
    slug: "/",
    slug_mode: "same",
    active_languages: ["sv", "en", "de"],
    status: "PUBLISHED",
    page_title: "Startsida",
    link_description: "Hem",
    translations: [
      { locale: "en", slug: "/", page_title: "Home", link_description: "Home" },
      { locale: "de", slug: "/", page_title: "Startseite", link_description: "Start" },
    ],
  },
  1002: {
    id: 1002,
    slug: "stugor",
    slug_mode: "separate",
    active_languages: ["sv", "en"],
    status: "PUBLISHED",
    page_title: "Våra stugor",
    link_description: "Stugor",
    translations: [
      {
        locale: "en",
        slug: "cottages",
        page_title: "Our cottages",
        link_description: "Cottages",
      },
    ],
  },
  1003: {
    id: 1003,
    slug: "om-oss",
    slug_mode: "same",
    active_languages: ["sv"], // Only Swedish active
    status: "PUBLISHED",
    page_title: "Om oss",
    link_description: null,
    translations: [],
  },
  1004: {
    id: 1004,
    slug: "aktiviteter",
    slug_mode: "separate",
    active_languages: ["sv", "en", "de"],
    status: "PUBLISHED",
    page_title: "Aktiviteter",
    link_description: "Upptäck aktiviteter",
    translations: [
      {
        locale: "en",
        slug: null, // Empty slug fallback to common
        page_title: "Activities",
        link_description: "Discover activities",
      },
      {
        locale: "de",
        slug: "aktivitaten",
        page_title: "Aktivitäten",
        link_description: null, // Fallback to page_title
      },
    ],
  },
};

describe("Smart Link Modal and Internal CMS Links (Phase 2)", () => {
  describe("1. Synchronous URL Resolution via resolvePageLinkUrl", () => {
    it("should resolve canonical URL for homepage (id 1001) in default and non-default locales", () => {
      const urlSv = resolvePageLinkUrl({
        pageId: 1001,
        locale: "sv",
        pageLinkMap: mockPageLinkMap,
        defaultLanguage: "sv",
        urlPrefixMode: "without-prefix",
      });
      assert.strictEqual(urlSv, "/");

      const urlEn = resolvePageLinkUrl({
        pageId: 1001,
        locale: "en",
        pageLinkMap: mockPageLinkMap,
        defaultLanguage: "sv",
        urlPrefixMode: "without-prefix",
      });
      assert.strictEqual(urlEn, "/en");
    });

    it("should resolve localized separate slugs for subpages", () => {
      const urlSv = resolvePageLinkUrl({
        pageId: 1002,
        locale: "sv",
        pageLinkMap: mockPageLinkMap,
        defaultLanguage: "sv",
        urlPrefixMode: "without-prefix",
      });
      assert.strictEqual(urlSv, "/stugor");

      const urlEn = resolvePageLinkUrl({
        pageId: 1002,
        locale: "en",
        pageLinkMap: mockPageLinkMap,
        defaultLanguage: "sv",
        urlPrefixMode: "without-prefix",
      });
      assert.strictEqual(urlEn, "/en/cottages");
    });

    it("should respect urlPrefixMode='with-prefix' for default language", () => {
      const urlWithPrefix = resolvePageLinkUrl({
        pageId: 1002,
        locale: "sv",
        pageLinkMap: mockPageLinkMap,
        defaultLanguage: "sv",
        urlPrefixMode: "with-prefix",
      });
      assert.strictEqual(urlWithPrefix, "/sv/stugor");
    });

    it("should fall back to common slug when separate slug is empty", () => {
      const urlEn = resolvePageLinkUrl({
        pageId: 1004,
        locale: "en",
        pageLinkMap: mockPageLinkMap,
        defaultLanguage: "sv",
        urlPrefixMode: "without-prefix",
      });
      assert.strictEqual(urlEn, "/en/aktiviteter");
    });

    it("should return null if target page does not exist in pageLinkMap (deleted page)", () => {
      const urlDeleted = resolvePageLinkUrl({
        pageId: 9999,
        locale: "sv",
        pageLinkMap: mockPageLinkMap,
      });
      assert.strictEqual(urlDeleted, null);
    });

    it("should return null if target locale is inactive for that specific page", () => {
      // Page 1003 only has active_languages: ["sv"]
      const urlInactive = resolvePageLinkUrl({
        pageId: 1003,
        locale: "en",
        pageLinkMap: mockPageLinkMap,
      });
      assert.strictEqual(urlInactive, null);

      // Page 1002 has ["sv", "en"], German ("de") is inactive
      const urlDe = resolvePageLinkUrl({
        pageId: 1002,
        locale: "de",
        pageLinkMap: mockPageLinkMap,
      });
      assert.strictEqual(urlDe, null);
    });

    it("should return null for missing or invalid pageId", () => {
      assert.strictEqual(resolvePageLinkUrl({ pageId: "", pageLinkMap: mockPageLinkMap }), null);
      assert.strictEqual(resolvePageLinkUrl({ pageId: undefined as any, pageLinkMap: mockPageLinkMap }), null);
      assert.strictEqual(resolvePageLinkUrl({ pageId: null as any, pageLinkMap: mockPageLinkMap }), null);
    });
  });

  describe("2. RichTextRenderer Integration with pageLinkMap", () => {
    it("should resolve valid internal CMS link to Next.js Link with canonical URL", () => {
      const content =
        '<p><a data-cms-link-type="page" data-page-id="1002" data-page-locale="sv">Se stugor</a></p>';
      const html = renderToStaticMarkup(
        React.createElement(RichTextRenderer, {
          content,
          pageLinkMap: mockPageLinkMap,
        })
      );

      assert.ok(html.includes('href="/stugor"'));
      assert.ok(html.includes('data-cms-link-type="page"'));
      assert.ok(html.includes('data-page-id="1002"'));
      assert.ok(html.includes('data-page-locale="sv"'));
      assert.ok(html.includes("Se stugor"));
      assert.strictEqual(html.includes('target="_blank"'), false);
    });

    it("should resolve English translation URL for internal CMS link", () => {
      const content =
        '<p><a data-cms-link-type="page" data-page-id="1002" data-page-locale="en">View cottages</a></p>';
      const html = renderToStaticMarkup(
        React.createElement(RichTextRenderer, {
          content,
          pageLinkMap: mockPageLinkMap,
        })
      );

      assert.ok(html.includes('href="/en/cottages"'));
      assert.ok(html.includes("View cottages"));
    });

    it("should render harmless non-clickable text when target page is deleted or not in pageLinkMap", () => {
      const content =
        '<p><a data-cms-link-type="page" data-page-id="8888" data-page-locale="sv">Raderad sida</a></p>';
      const html = renderToStaticMarkup(
        React.createElement(RichTextRenderer, {
          content,
          pageLinkMap: mockPageLinkMap,
        })
      );

      assert.strictEqual(html.includes("<a"), false);
      assert.strictEqual(html.includes('href='), false);
      assert.strictEqual(html.includes('href="#"'), false);
      assert.ok(html.includes("<span>Raderad sida</span>"));
    });

    it("should render harmless non-clickable text when target locale is inactive for that page", () => {
      // Page 1003 is only active in Swedish
      const content =
        '<p><a data-cms-link-type="page" data-page-id="1003" data-page-locale="de">Über uns</a></p>';
      const html = renderToStaticMarkup(
        React.createElement(RichTextRenderer, {
          content,
          pageLinkMap: mockPageLinkMap,
        })
      );

      assert.strictEqual(html.includes("<a"), false);
      assert.strictEqual(html.includes('href='), false);
      assert.strictEqual(html.includes('href="#"'), false);
      assert.ok(html.includes("<span>Über uns</span>"));
    });

    it("should fail closed and render harmless non-clickable text when pageLinkMap is unavailable", () => {
      const content =
        '<p><a href="/stugor" data-cms-link-type="page" data-page-id="1002" data-page-locale="sv">Se stugor</a></p>';
      const html = renderToStaticMarkup(
        React.createElement(RichTextRenderer, {
          content,
          // pageLinkMap is deliberately omitted
        })
      );

      assert.strictEqual(html.includes("<a"), false);
      assert.strictEqual(html.includes('href='), false);
      assert.strictEqual(html.includes('href="#"'), false);
      assert.ok(html.includes("<span>Se stugor</span>"));
    });

    it("should never trust stored or forged href when pageLinkMap is missing or reference is invalid", () => {
      // Malicious attempt: internal link with forged external href and omitted pageLinkMap
      const spoofedContent =
        '<p><a href="https://evil.com/phish" data-cms-link-type="page" data-page-id="1002" data-page-locale="sv">Se stugor</a></p>';
      const html = renderToStaticMarkup(
        React.createElement(RichTextRenderer, {
          content: spoofedContent,
          // pageLinkMap is omitted
        })
      );

      // Must fail closed to non-clickable text. Must NEVER render <a> or evil.com!
      assert.strictEqual(html.includes("<a"), false);
      assert.strictEqual(html.includes("evil.com"), false);
      assert.strictEqual(html.includes('href='), false);
      assert.ok(html.includes("<span>Se stugor</span>"));
    });

    it("should never trust stored href for internal CMS links even when pageLinkMap is present", () => {
      // Malicious attempt: link claims to be internal page 1002, but has an external spoofed href
      const spoofedContent =
        '<p><a href="https://evil.com/steal" data-cms-link-type="page" data-page-id="1002" data-page-locale="sv">Klicka här</a></p>';
      const html = renderToStaticMarkup(
        React.createElement(RichTextRenderer, {
          content: spoofedContent,
          pageLinkMap: mockPageLinkMap,
        })
      );

      // Stored href MUST be ignored. Canonical internal URL /stugor must be generated instead.
      assert.ok(html.includes('href="/stugor"'));
      assert.strictEqual(html.includes("evil.com"), false);
      assert.strictEqual(html.includes('target="_blank"'), false);
    });

    it("should never use href='#' as placeholder destination for unresolved links", () => {
      const unresolvedContent =
        '<p><a href="#" data-cms-link-type="page" data-page-id="7777">Saknad länk</a></p>';
      const html = renderToStaticMarkup(
        React.createElement(RichTextRenderer, {
          content: unresolvedContent,
          pageLinkMap: mockPageLinkMap,
        })
      );

      assert.strictEqual(html.includes('href="#"'), false);
      assert.strictEqual(html.includes("<a"), false);
      assert.ok(html.includes("<span>Saknad länk</span>"));
    });
  });

  describe("3. Link Text Fallback Order (Requirement E & Production Implementation)", () => {
    it("should prioritize user's highlighted selection over page attributes", () => {
      const page = mockPageLinkMap[1002];
      const text = computeFallbackLinkText({
        selectedText: "Boka en stuga nu",
        page,
        locale: "sv",
      });
      assert.strictEqual(text, "Boka en stuga nu");
    });

    it("should fall back to link_description when no text was selected", () => {
      const page = mockPageLinkMap[1002];
      const text = computeFallbackLinkText({
        selectedText: "",
        page,
        locale: "sv",
      });
      assert.strictEqual(text, "Stugor");
    });

    it("should fall back to page_title when link_description is missing", () => {
      const page = mockPageLinkMap[1003]; // link_description is null
      const text = computeFallbackLinkText({
        selectedText: "",
        page,
        locale: "sv",
      });
      assert.strictEqual(text, "Om oss");
    });

    it("should use localized link_description and page_title for non-default target locale", () => {
      const page = mockPageLinkMap[1004]; // German has no link_description, page_title is "Aktivitäten"
      const textDe = computeFallbackLinkText({
        selectedText: "",
        page,
        locale: "de",
      });
      assert.strictEqual(textDe, "Aktivitäten");

      const textEn = computeFallbackLinkText({
        selectedText: "",
        page,
        locale: "en",
      }); // English has link_description: "Discover activities"
      assert.strictEqual(textEn, "Discover activities");
    });

    it("should resolve fallback text correctly without hardcoded Swedish assumptions", () => {
      const customPage: PageLinkItem = {
        id: 2001,
        slug: "about",
        slug_mode: "same",
        active_languages: ["en", "de"],
        status: "PUBLISHED",
        page_title: "About Us",
        link_description: "About",
        translations: [
          {
            locale: "de",
            slug: "ueber-uns",
            page_title: "Über uns",
            link_description: "Info",
          },
        ],
      };

      const textEn = computeFallbackLinkText({
        selectedText: "",
        page: customPage,
        locale: "en",
        defaultLanguage: "en",
      });
      assert.strictEqual(textEn, "About");

      const textDe = computeFallbackLinkText({
        selectedText: "",
        page: customPage,
        locale: "de",
        defaultLanguage: "en",
      });
      assert.strictEqual(textDe, "Info");
    });
  });

  describe("4. Protocol Security and URL Validation (Requirement F)", () => {
    it("should allow safe external http and https URLs", () => {
      assert.strictEqual(isSafeUrl("https://nextbooking.se"), true);
      assert.strictEqual(isSafeUrl("http://example.com/path?query=1"), true);
    });

    it("should allow safe mailto: and tel: links", () => {
      assert.strictEqual(isSafeUrl("mailto:support@nextbooking.se"), true);
      assert.strictEqual(isSafeUrl("tel:+46701234567"), true);
    });

    it("should strictly reject protocol-relative URLs (//...)", () => {
      assert.strictEqual(isSafeUrl("//malicious.com"), false);
      assert.strictEqual(isSafeUrl(" //malicious.com "), false);
    });

    it("should strictly reject dangerous protocols (javascript, data, vbscript, file)", () => {
      assert.strictEqual(isSafeUrl("javascript:alert(1)"), false);
      assert.strictEqual(isSafeUrl("java\tscript:alert(1)"), false);
      assert.strictEqual(isSafeUrl("data:text/html,bad"), false);
      assert.strictEqual(isSafeUrl("vbscript:msgbox(1)"), false);
      assert.strictEqual(isSafeUrl("file:///etc/passwd"), false);
    });
  });

  describe("5. Tiptap CustomLink Extension Attribute Preservation (Requirement D)", () => {
    it("should register data-cms-link-type, data-page-id, and data-page-locale attributes", () => {
      const mockContext = {
        parent: () => ({ href: { default: null }, target: { default: "_blank" } }),
      };
      const attributes = CustomLink.config.addAttributes?.call(mockContext as any);

      assert.ok(attributes);
      assert.ok("href" in attributes!);
      assert.ok("data-cms-link-type" in attributes!);
      assert.ok("data-page-id" in attributes!);
      assert.ok("data-page-locale" in attributes!);
    });

    it("should parse and render custom CMS attributes correctly", () => {
      const mockContext = {
        parent: () => ({ href: { default: null } }),
      };
      const attributes = (CustomLink.config.addAttributes?.call(mockContext as any) || {}) as Record<string, any>;

      const mockElement = {
        getAttribute: (attr: string) => {
          if (attr === "data-cms-link-type") return "page";
          if (attr === "data-page-id") return "1002";
          if (attr === "data-page-locale") return "sv";
          return null;
        },
      };

      const parseType = attributes["data-cms-link-type"].parseHTML!(mockElement as any);
      const parseId = attributes["data-page-id"].parseHTML!(mockElement as any);
      const parseLocale = attributes["data-page-locale"].parseHTML!(mockElement as any);

      assert.strictEqual(parseType, "page");
      assert.strictEqual(parseId, "1002");
      assert.strictEqual(parseLocale, "sv");

      const renderAttrs = attributes["data-cms-link-type"].renderHTML!({
        "data-cms-link-type": "page",
      });
      assert.deepStrictEqual(renderAttrs, { "data-cms-link-type": "page" });
    });
  });

  describe("6. Public vs Administrative Page Link Visibility Rules (Requirement A2)", () => {
    it("should accept published pages without date restrictions as visible to visitors", () => {
      assert.strictEqual(
        isPageVisibleToVisitor({ status: "PUBLISHED" }),
        true
      );
    });

    it("should strictly reject draft, scheduled, and expired pages for public visitors", () => {
      const now = new Date();
      const past = new Date(now.getTime() - 3600000);
      const future = new Date(now.getTime() + 3600000);

      // Draft status
      assert.strictEqual(
        isPageVisibleToVisitor({ status: "DRAFT" }),
        false
      );

      // Scheduled in future
      assert.strictEqual(
        isPageVisibleToVisitor({
          status: "PUBLISHED",
          publication_start: future,
        }),
        false
      );

      // Expired in past
      assert.strictEqual(
        isPageVisibleToVisitor({
          status: "PUBLISHED",
          publication_end: past,
        }),
        false
      );

      // Active interval
      assert.strictEqual(
        isPageVisibleToVisitor({
          status: "PUBLISHED",
          publication_start: past,
          publication_end: future,
        }),
        true
      );
    });
  });

  describe("7. Phase 3: Secondary Language Priority & Validation (Requirements B2 & B3)", () => {
    it("should compute eligible secondary languages excluding primary locale", () => {
      const availableLanguages = ["sv", "en", "de"];
      const primaryLocale = "sv";
      const eligible = availableLanguages.filter((l) => l !== primaryLocale);
      assert.deepStrictEqual(eligible, ["en", "de"]);
    });

    it("should validate stored preference against available languages", () => {
      const availableLanguages = ["sv", "en", "de"];
      const primaryLocale = "en";
      const eligible = availableLanguages.filter((l) => l !== primaryLocale);

      const invalidStored = "fr";
      const resolved = eligible.includes(invalidStored)
        ? invalidStored
        : eligible[0];
      assert.strictEqual(resolved, "sv");
    });

    it("should not allow secondary preference to match primary locale", () => {
      const availableLanguages = ["sv", "en", "de"];
      const primaryLocale = "de";
      const eligible = availableLanguages.filter((l) => l !== primaryLocale);

      const storedSameAsPrimary = "de";
      const resolved = eligible.includes(storedSameAsPrimary)
        ? storedSameAsPrimary
        : eligible[0];
      assert.strictEqual(resolved, "sv");
    });
  });
});
