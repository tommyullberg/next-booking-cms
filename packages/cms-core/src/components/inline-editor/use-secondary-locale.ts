"use client";

import { useState, useEffect, useCallback } from "react";

export const SECONDARY_LOCALE_STORAGE_KEY = "cms_preferred_secondary_locale";

export interface UseSecondaryLocaleOptions {
  availableLanguages: string[];
  primaryLocale: string;
}

/**
 * SSR-safe hook to manage and persist the secondary editor language preference.
 *
 * Rules:
 * 1. Read from localStorage after mount to prevent hydration mismatches.
 * 2. Validate stored preference: must be in availableLanguages and differ from primaryLocale.
 * 3. Fall back to the first available language that differs from primaryLocale.
 * 4. Persist user updates to localStorage under cms_preferred_secondary_locale.
 * 5. Primary language is never changed by the secondary preference.
 */
export function useSecondaryLocale({
  availableLanguages,
  primaryLocale,
}: UseSecondaryLocaleOptions) {
  const normPrimary = (primaryLocale || "").toLowerCase();
  const eligibleLanguages = availableLanguages
    .map((l) => l.toLowerCase())
    .filter((l) => l !== normPrimary);

  const fallbackLocale = eligibleLanguages[0] || "";

  const [secondaryLocale, setSecondaryLocaleState] = useState<string>(fallbackLocale);
  const [isHydrated, setIsHydrated] = useState(false);

  useEffect(() => {
    setIsHydrated(true);
    try {
      const stored = localStorage.getItem(SECONDARY_LOCALE_STORAGE_KEY);
      if (stored) {
        const normStored = stored.trim().toLowerCase();
        if (eligibleLanguages.includes(normStored)) {
          setSecondaryLocaleState(normStored);
          return;
        }
      }
    } catch {
      // LocalStorage might be disabled or unavailable
    }
    setSecondaryLocaleState(fallbackLocale);
  }, [eligibleLanguages.join(","), fallbackLocale]);

  const setSecondaryLocale = useCallback(
    (newLocale: string) => {
      const norm = newLocale.trim().toLowerCase();
      if (eligibleLanguages.includes(norm)) {
        setSecondaryLocaleState(norm);
        try {
          localStorage.setItem(SECONDARY_LOCALE_STORAGE_KEY, norm);
        } catch {
          // Ignore write failure
        }
      }
    },
    [eligibleLanguages]
  );

  return {
    secondaryLocale,
    setSecondaryLocale,
    eligibleLanguages,
    isHydrated,
  };
}
