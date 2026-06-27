export type PublicLocale = "sv" | "en" | "de" | "fi" | "no" | "da";

export type PublicMessages = typeof import("./messages/en.json");

export type PublicNamespace = keyof PublicMessages;

export type PublicNamespaceStringKeys<N extends PublicNamespace> = {
  [K in keyof PublicMessages[N]]: PublicMessages[N][K] extends string ? K : never;
}[keyof PublicMessages[N]];
