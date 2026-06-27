import svMessages from "./messages/sv.json";
import enMessages from "./messages/en.json";
import deMessages from "./messages/de.json";
import fiMessages from "./messages/fi.json";
import noMessages from "./messages/no.json";
import daMessages from "./messages/da.json";
import type { PublicLocale, PublicMessages } from "./types";

export const PUBLIC_LOCALES: readonly PublicLocale[] = [
  "sv",
  "en",
  "de",
  "fi",
  "no",
  "da",
] as const;

const PUBLIC_MESSAGES_MAP: Record<PublicLocale, PublicMessages> = {
  sv: svMessages,
  en: enMessages,
  de: deMessages,
  fi: fiMessages,
  no: noMessages,
  da: daMessages,
};

const PUBLIC_INTL_TAGS: Record<PublicLocale, string> = {
  sv: "sv-SE",
  en: "en-GB",
  de: "de-DE",
  fi: "fi-FI",
  no: "nb-NO",
  da: "da-DK",
};

export function normalizePublicLocale(locale?: string | null): PublicLocale {
  const norm = (locale || "").toLowerCase().trim().split(/[-_]/)[0];
  if (norm === "nb" || norm === "nn") {
    return "no";
  }
  if ((PUBLIC_LOCALES as readonly string[]).includes(norm)) {
    return norm as PublicLocale;
  }
  return "en";
}

export function getPublicMessages(locale?: string | null): PublicMessages {
  return PUBLIC_MESSAGES_MAP[normalizePublicLocale(locale)];
}

export function getPublicIntlTag(locale?: string | null): string {
  return PUBLIC_INTL_TAGS[normalizePublicLocale(locale)];
}

export function formatPublicMessage(
  template: string,
  values?: Record<string, string | number>
): string {
  if (!values) return template;
  return template.replace(/\{([a-zA-Z0-9_]+)\}/g, (match, key) => {
    if (Object.prototype.hasOwnProperty.call(values, key)) {
      return String(values[key]);
    }
    return match;
  });
}
