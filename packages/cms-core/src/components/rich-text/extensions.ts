import StarterKit from "@tiptap/starter-kit";
import Underline from "@tiptap/extension-underline";
import Placeholder from "@tiptap/extension-placeholder";
import { CustomLink } from "./link-extension";

export interface RichTextExtensionsOptions {
  placeholder?: string;
  adminLanguage?: "sv" | "en";
}

/**
 * Builds the Tiptap extension set for RichTextEditor.
 * Disables StarterKit's bundled link and underline extensions so CustomLink
 * (with CMS metadata attributes) and Underline are each registered once.
 */
export function buildRichTextExtensions(options?: RichTextExtensionsOptions) {
  const defaultPlaceholder =
    options?.adminLanguage === "sv"
      ? "Skriv innehåll här..."
      : "Write content here...";

  return [
    StarterKit.configure({
      // Enforce that H1 is NEVER available in headings
      heading: {
        levels: [2, 3, 4],
      },
      // Avoid duplicate extension registrations in Tiptap v3
      link: false,
      underline: false,
    }),
    Underline,
    CustomLink.configure({
      openOnClick: false,
      HTMLAttributes: {
        rel: "noopener noreferrer",
      },
    }),
    Placeholder.configure({
      placeholder: options?.placeholder || defaultPlaceholder,
    }),
  ];
}
