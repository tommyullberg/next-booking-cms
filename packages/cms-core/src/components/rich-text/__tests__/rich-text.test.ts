import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  flattenExtensions,
  getAttributesFromExtensions,
} from "@tiptap/core";
import {
  TOOLBAR_PRESETS,
  resolveToolbarActions,
} from "../presets";
import {
  isSafeUrl,
  sanitizeRichTextHtml,
  ALLOWED_RICH_TEXT_TAGS,
  ALLOWED_RICH_TEXT_ATTR,
} from "../sanitizer";
import { RichTextRenderer } from "../rich-text-renderer";
import { buildRichTextExtensions } from "../extensions";

describe("Rich Text Editor & Renderer Foundation (Phase 1)", () => {
  describe("1. Toolbar Presets & Action Resolution", () => {
    it("should define minimal preset correctly", () => {
      assert.deepStrictEqual(TOOLBAR_PRESETS.minimal, [
        "bold",
        "italic",
        "link",
        "clearMarks",
        "html",
      ]);
    });

    it("should define standard preset correctly without h1", () => {
      assert.deepStrictEqual(TOOLBAR_PRESETS.standard, [
        "h2",
        "h3",
        "bold",
        "italic",
        "underline",
        "bulletList",
        "orderedList",
        "link",
        "clearMarks",
        "html",
      ]);
      assert.strictEqual(
        (TOOLBAR_PRESETS.standard as readonly string[]).includes("h1"),
        false
      );
    });

    it("should define full preset correctly without h1", () => {
      assert.deepStrictEqual(TOOLBAR_PRESETS.full, [
        "h2",
        "h3",
        "h4",
        "bold",
        "italic",
        "underline",
        "strike",
        "bulletList",
        "orderedList",
        "blockquote",
        "horizontalRule",
        "link",
        "clearMarks",
        "html",
      ]);
      assert.strictEqual(
        (TOOLBAR_PRESETS.full as readonly string[]).includes("h1"),
        false
      );
    });

    it("should resolve undefined or empty config to standard preset", () => {
      assert.deepStrictEqual(
        resolveToolbarActions(undefined),
        [...TOOLBAR_PRESETS.standard]
      );
    });

    it("should resolve preset name strings correctly", () => {
      assert.deepStrictEqual(
        resolveToolbarActions("minimal"),
        [...TOOLBAR_PRESETS.minimal]
      );
      assert.deepStrictEqual(
        resolveToolbarActions("full"),
        [...TOOLBAR_PRESETS.full]
      );
    });

    it("should strictly disallow and filter out 'h1' even in custom arrays", () => {
      const customWithH1: any = ["h1", "bold", "italic", "h2"];
      const resolved = resolveToolbarActions(customWithH1);

      assert.deepStrictEqual(resolved, ["bold", "italic", "h2"]);
      assert.strictEqual(resolved.includes("h1" as any), false);
    });

    it("should filter out unknown or invalid toolbar action tokens", () => {
      const customWithInvalid: any = ["bold", "nonExistentAction", "italic", 123];
      const resolved = resolveToolbarActions(customWithInvalid);

      assert.deepStrictEqual(resolved, ["bold", "italic"]);
    });
  });

  describe("2. Safe URL Protocol Validator (isSafeUrl)", () => {
    it("should permit safe absolute http and https URLs", () => {
      assert.strictEqual(isSafeUrl("https://example.com"), true);
      assert.strictEqual(isSafeUrl("http://example.com/page?query=1"), true);
    });

    it("should permit safe mailto and tel links", () => {
      assert.strictEqual(isSafeUrl("mailto:info@example.com"), true);
      assert.strictEqual(isSafeUrl("tel:+46701234567"), true);
    });

    it("should permit single-slash root-relative internal links", () => {
      assert.strictEqual(isSafeUrl("/stugor"), true);
      assert.strictEqual(isSafeUrl("/en/about-us#team"), true);
      assert.strictEqual(isSafeUrl("/"), true);
    });

    it("should reject protocol-relative URLs starting with //", () => {
      assert.strictEqual(isSafeUrl("//evil.com"), false);
      assert.strictEqual(isSafeUrl("//evil.com/phishing"), false);
    });

    it("should reject unsafe protocols: javascript:, data:, vbscript:, file:", () => {
      assert.strictEqual(isSafeUrl("javascript:alert(1)"), false);
      assert.strictEqual(isSafeUrl("JAVASCRIPT:alert(1)"), false);
      assert.strictEqual(isSafeUrl("java\tscript:alert(1)"), false);
      assert.strictEqual(isSafeUrl("javascript :alert(1)"), false);
      assert.strictEqual(isSafeUrl("data:text/html;base64,PHNjcmlwdD4="), false);
      assert.strictEqual(isSafeUrl("vbscript:msgbox(1)"), false);
      assert.strictEqual(isSafeUrl("file:///etc/passwd"), false);
    });

    it("should return false for null, undefined, and empty string", () => {
      assert.strictEqual(isSafeUrl(null), false);
      assert.strictEqual(isSafeUrl(undefined), false);
      assert.strictEqual(isSafeUrl(""), false);
      assert.strictEqual(isSafeUrl("   "), false);
    });
  });

  describe("3. HTML Sanitization with Explicit Allowlist", () => {
    it("should preserve permitted tags (h2, h3, h4, p, strong, em, u, s, ul, ol, li, blockquote, hr)", () => {
      const input =
        "<h2>Heading 2</h2><p>Paragraph with <strong>bold</strong> and <em>italic</em>.</p><ul><li>Item 1</li></ul><blockquote>Quote</blockquote><hr>";
      const sanitized = sanitizeRichTextHtml(input);

      assert.ok(sanitized.includes("<h2>Heading 2</h2>"));
      assert.ok(sanitized.includes("<p>Paragraph"));
      assert.ok(sanitized.includes("<strong>bold</strong>"));
      assert.ok(sanitized.includes("<em>italic</em>"));
      assert.ok(sanitized.includes("<ul><li>Item 1</li></ul>"));
      assert.ok(sanitized.includes("<blockquote>Quote</blockquote>"));
      assert.ok(sanitized.includes("<hr>"));
    });

    it("should strip forbidden h1 tag", () => {
      const input = "<h1>Top Heading 1</h1><p>Body</p>";
      const sanitized = sanitizeRichTextHtml(input);

      assert.strictEqual(sanitized.includes("<h1>"), false);
      assert.strictEqual(sanitized.includes("</h1>"), false);
      assert.ok(sanitized.includes("Top Heading 1"));
      assert.ok(sanitized.includes("<p>Body</p>"));
    });

    it("should strip malicious script, iframe, object, embed, style and form tags", () => {
      const malicious =
        '<p>Safe</p><script>alert("XSS")</script><iframe src="//evil.com"></iframe><style>body{display:none}</style><object data="test"></object><form action="/steal"><input></form>';
      const sanitized = sanitizeRichTextHtml(malicious);

      assert.strictEqual(sanitized.includes("<script"), false);
      assert.strictEqual(sanitized.includes("<iframe"), false);
      assert.strictEqual(sanitized.includes("<style"), false);
      assert.strictEqual(sanitized.includes("<object"), false);
      assert.strictEqual(sanitized.includes("<form"), false);
      assert.ok(sanitized.includes("<p>Safe</p>"));
    });

    it("should strip inline event handlers (onerror, onload, onclick)", () => {
      const xssAttr =
        '<img src="x" onerror="alert(1)"><p onclick="steal()">Click</p><a href="https://example.com" onmouseover="harm()">Link</a>';
      const sanitized = sanitizeRichTextHtml(xssAttr);

      assert.strictEqual(sanitized.includes("onerror"), false);
      assert.strictEqual(sanitized.includes("onclick"), false);
      assert.strictEqual(sanitized.includes("onmouseover"), false);
    });

    it("should preserve internal CMS link metadata attributes while stripping arbitrary data-* attributes", () => {
      const htmlWithDataAttrs =
        '<a href="/stugor" data-cms-link-type="page" data-page-id="1002" data-page-locale="sv" data-custom="strip-me" data-evil="malicious">Våra stugor</a><p data-tracker="xyz">Text</p>';
      const sanitized = sanitizeRichTextHtml(htmlWithDataAttrs);

      assert.ok(sanitized.includes('data-cms-link-type="page"'));
      assert.ok(sanitized.includes('data-page-id="1002"'));
      assert.ok(sanitized.includes('data-page-locale="sv"'));
      assert.ok(sanitized.includes('href="/stugor"'));
      // Arbitrary data attributes must be strictly stripped
      assert.strictEqual(sanitized.includes("data-custom"), false);
      assert.strictEqual(sanitized.includes("data-evil"), false);
      assert.strictEqual(sanitized.includes("data-tracker"), false);
    });

    it("should strip javascript: URLs from anchor href attributes", () => {
      const jsLink = '<a href="javascript:alert(1)">Dangerous link</a>';
      const sanitized = sanitizeRichTextHtml(jsLink);

      assert.strictEqual(sanitized.includes("javascript:"), false);
    });

    it("should handle empty, null or undefined input safely without throwing", () => {
      assert.strictEqual(sanitizeRichTextHtml(null), "");
      assert.strictEqual(sanitizeRichTextHtml(undefined), "");
      assert.strictEqual(sanitizeRichTextHtml(""), "");
    });
  });

  describe("4. Allowlist Structure Inspection", () => {
    it("should explicitly include required formatting tags in ALLOWED_RICH_TEXT_TAGS", () => {
      const tags = new Set<string>(ALLOWED_RICH_TEXT_TAGS);
      assert.ok(tags.has("h2"));
      assert.ok(tags.has("h3"));
      assert.ok(tags.has("h4"));
      assert.ok(tags.has("p"));
      assert.ok(tags.has("strong"));
      assert.ok(tags.has("em"));
      assert.ok(tags.has("u"));
      assert.ok(tags.has("s"));
      assert.ok(tags.has("ul"));
      assert.ok(tags.has("ol"));
      assert.ok(tags.has("li"));
      assert.ok(tags.has("blockquote"));
      assert.ok(tags.has("hr"));
      assert.ok(tags.has("a"));
      assert.strictEqual(tags.has("h1" as any), false);
    });

    it("should explicitly include CMS link attributes in ALLOWED_RICH_TEXT_ATTR", () => {
      const attrs = new Set<string>(ALLOWED_RICH_TEXT_ATTR);
      assert.ok(attrs.has("data-cms-link-type"));
      assert.ok(attrs.has("data-page-id"));
      assert.ok(attrs.has("data-page-locale"));
      assert.ok(attrs.has("href"));
      assert.ok(attrs.has("target"));
      assert.ok(attrs.has("rel"));
    });
  });

  describe("5. RichTextRenderer Node & Link Resolution Rules", () => {
    it("should render external HTTPS links with target='_blank' and forced rel='noopener noreferrer'", () => {
      const input = '<p>Check <a href="https://example.com">Example</a></p>';
      const html = renderToStaticMarkup(React.createElement(RichTextRenderer, { content: input }));

      assert.ok(html.includes('href="https://example.com"'));
      assert.ok(html.includes('target="_blank"'));
      assert.ok(html.includes('rel="noopener noreferrer"'));
    });

    it("should never trust stored rel and strictly enforce rel='noopener noreferrer' when target is _blank", () => {
      const maliciousRel =
        '<p><a href="https://evil.com" target="_blank" rel="opener">Link</a></p>';
      const html = renderToStaticMarkup(React.createElement(RichTextRenderer, { content: maliciousRel }));

      assert.ok(html.includes('rel="noopener noreferrer"'));
      assert.strictEqual(html.includes('opener"'), false);
    });

    it("should allow target='_self' for external links if explicitly specified without forcing target='_blank'", () => {
      const selfLink =
        '<p><a href="https://example.com" target="_self">Self Link</a></p>';
      const html = renderToStaticMarkup(React.createElement(RichTextRenderer, { content: selfLink }));

      assert.ok(html.includes('target="_self"'));
      assert.strictEqual(html.includes('target="_blank"'), false);
    });

    it("should render mailto links as normal anchors without target='_blank'", () => {
      const mailtoInput = '<p><a href="mailto:info@nextbooking.se">Contact</a></p>';
      const html = renderToStaticMarkup(React.createElement(RichTextRenderer, { content: mailtoInput }));

      assert.ok(html.includes('href="mailto:info@nextbooking.se"'));
      assert.strictEqual(html.includes('target="_blank"'), false);
    });

    it("should render tel links as normal anchors without target='_blank'", () => {
      const telInput = '<p><a href="tel:+46701234567">Call us</a></p>';
      const html = renderToStaticMarkup(React.createElement(RichTextRenderer, { content: telInput }));

      assert.ok(html.includes('href="tel:+46701234567"'));
      assert.strictEqual(html.includes('target="_blank"'), false);
    });

    it("should reject protocol-relative URLs (//evil.com) and render as inert text span", () => {
      const protocolRelative = '<p><a href="//evil.com/phishing">Phishing</a></p>';
      const html = renderToStaticMarkup(React.createElement(RichTextRenderer, { content: protocolRelative }));

      assert.strictEqual(html.includes('<a href="//evil.com'), false);
      assert.ok(html.includes("Phishing"));
      assert.ok(html.includes("<span>Phishing</span>"));
    });

    it("should reject unsafe URLs (javascript:) and render as inert text span", () => {
      const unsafeInput = '<p><a href="javascript:alert(1)">Exploit</a></p>';
      const html = renderToStaticMarkup(React.createElement(RichTextRenderer, { content: unsafeInput }));

      assert.strictEqual(html.includes('href="javascript:'), false);
      assert.ok(html.includes("Exploit"));
    });

    it("should render internal CMS links with metadata via Next.js Link when pageLinkMap is provided", () => {
      const internalInput =
        '<p><a href="/stugor" data-cms-link-type="page" data-page-id="1002" data-page-locale="sv">Våra stugor</a></p>';
      const mockLinkMap = {
        1002: {
          id: 1002,
          slug: "stugor",
          slug_mode: "same" as const,
          active_languages: ["sv"],
          status: "PUBLISHED",
          page_title: "Våra stugor",
          link_description: "Stugor",
        },
      };
      const html = renderToStaticMarkup(
        React.createElement(RichTextRenderer, {
          content: internalInput,
          pageLinkMap: mockLinkMap,
        })
      );

      assert.ok(html.includes('href="/stugor"'));
      assert.ok(html.includes('data-cms-link-type="page"'));
      assert.ok(html.includes('data-page-id="1002"'));
      assert.ok(html.includes('data-page-locale="sv"'));
      assert.strictEqual(html.includes('target="_blank"'), false);
    });

    it("should fail closed and render harmless non-clickable text when pageLinkMap is missing", () => {
      const internalInput =
        '<p><a href="/stugor" data-cms-link-type="page" data-page-id="1002" data-page-locale="sv">Våra stugor</a></p>';
      const html = renderToStaticMarkup(
        React.createElement(RichTextRenderer, {
          content: internalInput,
          // pageLinkMap omitted -> must fail closed
        })
      );

      assert.strictEqual(html.includes("<a"), false);
      assert.strictEqual(html.includes('href='), false);
      assert.ok(html.includes("<span>Våra stugor</span>"));
    });

    it("should render internal CMS links with missing href as non-clickable text without href='#'", () => {
      const missingHrefInput =
        '<p><a data-cms-link-type="page" data-page-id="1005" data-page-locale="en">Unresolved Page</a></p>';
      const html = renderToStaticMarkup(React.createElement(RichTextRenderer, { content: missingHrefInput }));

      assert.strictEqual(html.includes('href="#"'), false);
      assert.strictEqual(html.includes("<a"), false);
      assert.ok(html.includes("<span>Unresolved Page</span>"));
    });

    it("should render internal CMS links with invalid or malicious href as non-clickable text", () => {
      const invalidHrefInput =
        '<p><a href="javascript:alert(1)" data-cms-link-type="page" data-page-id="1005">Invalid Link</a></p>';
      const html = renderToStaticMarkup(React.createElement(RichTextRenderer, { content: invalidHrefInput }));

      assert.strictEqual(html.includes('href='), false);
      assert.strictEqual(html.includes("<a"), false);
      assert.ok(html.includes("<span>Invalid Link</span>"));
    });

    it("should render internal CMS links with href='#' placeholder as non-clickable text", () => {
      const hashHrefInput =
        '<p><a href="#" data-cms-link-type="page" data-page-id="1005">Placeholder Link</a></p>';
      const html = renderToStaticMarkup(React.createElement(RichTextRenderer, { content: hashHrefInput }));

      assert.strictEqual(html.includes('href="#"'), false);
      assert.strictEqual(html.includes("<a"), false);
      assert.ok(html.includes("<span>Placeholder Link</span>"));
    });

    it("should render internal CMS links with protocol-relative href as non-clickable text without becoming external links", () => {
      const protocolRelativeInternal =
        '<p><a href="//evil.com/stugor" data-cms-link-type="page" data-page-id="1005">Spoofed Link</a></p>';
      const html = renderToStaticMarkup(React.createElement(RichTextRenderer, { content: protocolRelativeInternal }));

      assert.strictEqual(html.includes("<a"), false);
      assert.strictEqual(html.includes("target="), false);
      assert.strictEqual(html.includes('href='), false);
      assert.ok(html.includes("<span>Spoofed Link</span>"));
    });

    it("should wrap output in scoped .cms-rich-text container", () => {
      const input = "<p>Standard body text</p>";
      const html = renderToStaticMarkup(React.createElement(RichTextRenderer, { content: input }));

      assert.ok(html.includes('class="cms-rich-text"'));
    });
  });

  describe("6. Tiptap Extension Composition (buildRichTextExtensions)", () => {
    it("should register no duplicate extension names across all flattened extensions", () => {
      const flattened = flattenExtensions(buildRichTextExtensions());
      const names = flattened.map((ext) => ext.name);
      const counts = new Map<string, number>();

      for (const name of names) {
        counts.set(name, (counts.get(name) ?? 0) + 1);
      }

      const duplicates = Array.from(counts.entries())
        .filter(([, count]) => count > 1)
        .map(([name, count]) => `${name} (${count})`);

      assert.deepStrictEqual(
        duplicates,
        [],
        `Duplicate Tiptap extensions detected: ${duplicates.join(", ")}`
      );
    });

    it("should register link and underline exactly once each", () => {
      const flattened = flattenExtensions(buildRichTextExtensions());
      const linkCount = flattened.filter((ext) => ext.name === "link").length;
      const underlineCount = flattened.filter((ext) => ext.name === "underline").length;

      assert.strictEqual(linkCount, 1);
      assert.strictEqual(underlineCount, 1);
    });

    it("should register CMS link metadata attributes on the single link extension", () => {
      const flattened = flattenExtensions(buildRichTextExtensions());
      const linkAttrs = getAttributesFromExtensions(flattened)
        .filter((entry) => entry.type === "link")
        .map((entry) => entry.name);
      const attrSet = new Set(linkAttrs);

      assert.ok(attrSet.has("data-cms-link-type"));
      assert.ok(attrSet.has("data-page-id"));
      assert.ok(attrSet.has("data-page-locale"));
    });

    it("should restrict heading levels to [2, 3, 4] and exclude level 1", () => {
      const flattened = flattenExtensions(buildRichTextExtensions());
      const heading = flattened.find((ext) => ext.name === "heading");

      assert.ok(heading, "Expected heading extension to be registered");
      assert.deepStrictEqual(heading.options.levels, [2, 3, 4]);
      assert.strictEqual(heading.options.levels.includes(1), false);
    });

    it("should configure placeholder override and adminLanguage defaults", () => {
      const getPlaceholder = (options?: Parameters<typeof buildRichTextExtensions>[0]) => {
        const flattened = flattenExtensions(buildRichTextExtensions(options));
        const placeholderExt = flattened.find((ext) => ext.name === "placeholder");
        assert.ok(placeholderExt, "Expected placeholder extension to be registered");
        return placeholderExt.options.placeholder;
      };

      assert.strictEqual(getPlaceholder(), "Write content here...");
      assert.strictEqual(getPlaceholder({ adminLanguage: "en" }), "Write content here...");
      assert.strictEqual(getPlaceholder({ adminLanguage: "sv" }), "Skriv innehåll här...");
      assert.strictEqual(
        getPlaceholder({ adminLanguage: "sv", placeholder: "Custom placeholder" }),
        "Custom placeholder"
      );
    });
  });
});
