import { describe, it } from "node:test";
import assert from "node:assert/strict";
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

    it("should preserve internal CMS link metadata attributes", () => {
      const internalLinkHtml =
        '<a href="/stugor" data-cms-link-type="page" data-page-id="1002" data-page-locale="sv">Våra stugor</a>';
      const sanitized = sanitizeRichTextHtml(internalLinkHtml);

      assert.ok(sanitized.includes('data-cms-link-type="page"'));
      assert.ok(sanitized.includes('data-page-id="1002"'));
      assert.ok(sanitized.includes('data-page-locale="sv"'));
      assert.ok(sanitized.includes('href="/stugor"'));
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
});
