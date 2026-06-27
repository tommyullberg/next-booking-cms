import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  PUBLIC_LOCALES,
  formatPublicMessage,
  getPublicIntlTag,
  getPublicMessages,
  normalizePublicLocale,
} from "../get-public-messages";

type JsonObject = Record<string, unknown>;

function collectLeafEntries(
  obj: JsonObject,
  prefix = ""
): Map<string, string | string[]> {
  const out = new Map<string, string | string[]>();
  for (const [key, value] of Object.entries(obj)) {
    const path = prefix ? `${prefix}.${key}` : key;
    if (typeof value === "string") {
      out.set(path, value);
    } else if (Array.isArray(value)) {
      out.set(
        path,
        value.map((item) => String(item))
      );
    } else if (value && typeof value === "object") {
      for (const [childKey, childVal] of collectLeafEntries(
        value as JsonObject,
        path
      )) {
        out.set(childKey, childVal);
      }
    }
  }
  return out;
}

function extractPlaceholders(template: string): string[] {
  const matches = template.match(/\{([a-zA-Z0-9_]+)\}/g) || [];
  return Array.from(new Set(matches)).sort();
}

describe("Public Visitor i18n", () => {
  it("keeps strict key, array length, non-empty, and placeholder parity across all 6 locales", () => {
    const enEntries = collectLeafEntries(
      getPublicMessages("en") as unknown as JsonObject
    );
    const enKeys = Array.from(enEntries.keys()).sort();

    assert.ok(enKeys.length > 0, "Expected public translation keys");

    for (const locale of PUBLIC_LOCALES) {
      const msgs = getPublicMessages(locale) as unknown as JsonObject;
      const entries = collectLeafEntries(msgs);
      const keys = Array.from(entries.keys()).sort();

      assert.deepEqual(
        keys,
        enKeys,
        `Locale '${locale}' keys do not match 'en' keys`
      );

      for (const [key, enVal] of enEntries.entries()) {
        const locVal = entries.get(key);
        assert.ok(locVal !== undefined, `Missing key '${key}' in '${locale}'`);

        if (Array.isArray(enVal)) {
          assert.ok(
            Array.isArray(locVal),
            `Key '${key}' in '${locale}' should be an array`
          );
          assert.equal(
            locVal.length,
            enVal.length,
            `Array length mismatch for '${key}' in '${locale}'`
          );
          for (const item of locVal) {
            assert.ok(
              item.trim().length > 0,
              `Empty array item in '${key}' for '${locale}'`
            );
          }
        } else {
          assert.equal(
            typeof locVal,
            "string",
            `Key '${key}' in '${locale}' should be a string`
          );
          assert.ok(
            (locVal as string).trim().length > 0,
            `Empty string for '${key}' in '${locale}'`
          );
          assert.deepEqual(
            extractPlaceholders(locVal as string),
            extractPlaceholders(enVal),
            `Placeholder mismatch for '${key}' in '${locale}'`
          );
        }
      }

      const dates = getPublicMessages(locale).dates;
      assert.equal(dates.months.length, 12, `${locale}: expected 12 months`);
      assert.equal(
        dates.weekdaysShort.length,
        7,
        `${locale}: expected 7 short weekdays`
      );
      assert.equal(
        dates.weekdaysInitials.length,
        7,
        `${locale}: expected 7 weekday initials`
      );
    }
  });

  it("normalizes locales, resolves Intl tags, and formats placeholders safely", () => {
    assert.equal(normalizePublicLocale("sv"), "sv");
    assert.equal(normalizePublicLocale("SV-SE"), "sv");
    assert.equal(normalizePublicLocale("nb"), "no");
    assert.equal(normalizePublicLocale("nn-NO"), "no");
    assert.equal(normalizePublicLocale("DE_AT"), "de");
    assert.equal(normalizePublicLocale("fr"), "en");
    assert.equal(normalizePublicLocale(null), "en");

    assert.equal(getPublicIntlTag("sv"), "sv-SE");
    assert.equal(getPublicIntlTag("en"), "en-GB");
    assert.equal(getPublicIntlTag("de"), "de-DE");
    assert.equal(getPublicIntlTag("fi"), "fi-FI");
    assert.equal(getPublicIntlTag("no"), "nb-NO");
    assert.equal(getPublicIntlTag("da"), "da-DK");

    assert.equal(
      formatPublicMessage("Image {current} of {total}", {
        current: 2,
        total: 8,
      }),
      "Image 2 of 8"
    );
    assert.equal(
      formatPublicMessage("Hello {name}, {missing}", { name: "Ada" }),
      "Hello Ada, {missing}"
    );
  });
});
