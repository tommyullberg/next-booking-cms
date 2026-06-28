import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  buildCmsPageMetadata,
  formatPageTitleWithSuffix,
} from "../metadata";

describe("formatPageTitleWithSuffix", () => {
  it("appends site suffix cleanly when missing", () => {
    assert.strictEqual(
      formatPageTitleWithSuffix("Strandvillan", " | NextBooking Demo"),
      "Strandvillan | NextBooking Demo"
    );
  });

  it("returns base title unchanged when suffix is empty", () => {
    assert.strictEqual(formatPageTitleWithSuffix("Strandvillan", ""), "Strandvillan");
    assert.strictEqual(formatPageTitleWithSuffix("Strandvillan", undefined), "Strandvillan");
  });

  it("never duplicates an existing suffix or brand name", () => {
    assert.strictEqual(
      formatPageTitleWithSuffix(
        "Strandvillan | NextBooking Demo",
        " | NextBooking Demo"
      ),
      "Strandvillan | NextBooking Demo"
    );
    assert.strictEqual(
      formatPageTitleWithSuffix("NextBooking Demo", " | NextBooking Demo"),
      "NextBooking Demo"
    );
  });
});

describe("buildCmsPageMetadata", () => {
  it("resolves primary default-language meta title and description with suffix", () => {
    const meta = buildCmsPageMetadata({
      page: {
        page_title: "Strandvillan",
        meta_title: "Strandvillan – Gotland",
        meta_description: "Lyxig strandvilla vid havet.",
        current_locale: "sv",
        language_context: { defaultLanguage: "sv", currentLocale: "sv" },
        translations: [
          {
            locale: "en",
            page_title: "Strandvillan",
            meta_title: "Strandvillan EN",
            meta_description: "Luxury beach villa.",
          },
        ],
      },
      settings: { defaultLanguage: "sv", titleSuffix: " | NextBooking Demo" },
      fallbackTitle: "NextBooking Demo",
    });

    assert.strictEqual(meta.title, "Strandvillan – Gotland | NextBooking Demo");
    assert.strictEqual(meta.description, "Lyxig strandvilla vid havet.");
    assert.strictEqual(
      meta.openGraph?.title,
      "Strandvillan – Gotland | NextBooking Demo"
    );
  });

  it("resolves localized meta fields and falls back to localized page_title", () => {
    const meta = buildCmsPageMetadata({
      page: {
        page_title: "Boenden",
        meta_title: "Boenden",
        meta_description: "Svensk beskrivning",
        current_locale: "de",
        language_context: { defaultLanguage: "sv", currentLocale: "de" },
        translations: [
          {
            locale: "de",
            page_title: "Unterkünfte",
            meta_title: "",
            meta_description: "Deutsche Beschreibung",
          },
        ],
      },
      settings: { defaultLanguage: "sv", titleSuffix: " | NextBooking Demo" },
      fallbackTitle: "NextBooking Demo",
    });

    assert.strictEqual(meta.title, "Unterkünfte | NextBooking Demo");
    assert.strictEqual(meta.description, "Deutsche Beschreibung");
  });
});
