import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { resolvePageLinkUrl } from "../link-resolver";
import { PageLinkMap, PageLinkItem, SmartLinkData } from "../link-types";
import { RichTextRenderer } from "../rich-text-renderer";
import { isSafeUrl } from "../sanitizer";
import { CustomLink } from "../link-extension";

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

    it("should never trust stored href for internal CMS links and never turn into external link", () => {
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

  describe("3. Link Text Fallback Order (Requirement E)", () => {
    function computeFallbackLinkText(
      selectedText: string,
      page: PageLinkItem,
      locale: string
    ): string {
      if (selectedText && selectedText.trim()) {
        return selectedText.trim();
      }
      if (locale && locale !== "sv" && page.translations) {
        const trans = page.translations.find((t) => t.locale.toLowerCase() === locale.toLowerCase());
        if (trans) {
          if (trans.link_description && trans.link_description.trim()) {
            return trans.link_description.trim();
          }
          if (trans.page_title && trans.page_title.trim()) {
            return trans.page_title.trim();
          }
        }
      }
      if (page.link_description && page.link_description.trim()) {
        return page.link_description.trim();
      }
      return page.page_title;
    }

    it("should prioritize user's highlighted selection over page attributes", () => {
      const page = mockPageLinkMap[1002];
      const text = computeFallbackLinkText("Boka en stuga nu", page, "sv");
      assert.strictEqual(text, "Boka en stuga nu");
    });

    it("should fall back to link_description when no text was selected", () => {
      const page = mockPageLinkMap[1002];
      const text = computeFallbackLinkText("", page, "sv");
      assert.strictEqual(text, "Stugor");
    });

    it("should fall back to page_title when link_description is missing", () => {
      const page = mockPageLinkMap[1003]; // link_description is null
      const text = computeFallbackLinkText("", page, "sv");
      assert.strictEqual(text, "Om oss");
    });

    it("should use localized link_description and page_title for non-default target locale", () => {
      const page = mockPageLinkMap[1004]; // German has no link_description, page_title is "Aktivitäten"
      const textDe = computeFallbackLinkText("", page, "de");
      assert.strictEqual(textDe, "Aktivitäten");

      const textEn = computeFallbackLinkText("", page, "en"); // English has link_description: "Discover activities"
      assert.strictEqual(textEn, "Discover activities");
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
});
