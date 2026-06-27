"use client";

import React, { createContext, useContext, useMemo } from "react";
import {
  formatPublicMessage,
  getPublicMessages,
  normalizePublicLocale,
} from "./get-public-messages";
import type {
  PublicLocale,
  PublicMessages,
  PublicNamespace,
  PublicNamespaceStringKeys,
} from "./types";

export interface PublicIntlContextValue {
  locale: PublicLocale;
  messages: PublicMessages;
}

const PublicIntlContext = createContext<PublicIntlContextValue>({
  locale: "sv",
  messages: getPublicMessages("sv"),
});

export interface PublicIntlProviderProps {
  locale?: string | null;
  children: React.ReactNode;
}

export function PublicIntlProvider({
  locale,
  children,
}: PublicIntlProviderProps) {
  const normalizedLocale = normalizePublicLocale(locale);
  const value = useMemo<PublicIntlContextValue>(
    () => ({
      locale: normalizedLocale,
      messages: getPublicMessages(normalizedLocale),
    }),
    [normalizedLocale]
  );

  return (
    <PublicIntlContext.Provider value={value}>
      {children}
    </PublicIntlContext.Provider>
  );
}

export function usePublicLocale(): PublicLocale {
  return useContext(PublicIntlContext).locale;
}

export function usePublicMessages(): PublicMessages {
  return useContext(PublicIntlContext).messages;
}

export function usePublicTranslations<N extends PublicNamespace>(namespace: N) {
  const { messages } = useContext(PublicIntlContext);
  const section = messages[namespace];

  return useMemo(() => {
    return function t(
      key: PublicNamespaceStringKeys<N>,
      values?: Record<string, string | number>
    ): string {
      const raw = section[key];
      if (typeof raw !== "string") {
        return String(key);
      }
      return formatPublicMessage(raw, values);
    };
  }, [section]);
}
