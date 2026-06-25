import { mergeAttributes } from "@tiptap/core";
import { Link } from "@tiptap/extension-link";

/**
 * Custom Tiptap Link mark extension that registers and preserves internal CMS
 * metadata attributes: data-cms-link-type, data-page-id, and data-page-locale.
 * Also parses and renders href-less internal CMS page links so Tiptap never
 * silently drops smart page links loaded from storage.
 */
export const CustomLink = Link.extend({
  addAttributes() {
    const parentAttrs =
      typeof this.parent === "function" ? this.parent() : {};

    return {
      ...parentAttrs,
      "data-cms-link-type": {
        default: null,
        parseHTML: (element) => element.getAttribute("data-cms-link-type"),
        renderHTML: (attributes) => {
          if (!attributes["data-cms-link-type"]) {
            return {};
          }
          return { "data-cms-link-type": attributes["data-cms-link-type"] };
        },
      },
      "data-page-id": {
        default: null,
        parseHTML: (element) => element.getAttribute("data-page-id"),
        renderHTML: (attributes) => {
          if (!attributes["data-page-id"]) {
            return {};
          }
          return { "data-page-id": attributes["data-page-id"] };
        },
      },
      "data-page-locale": {
        default: null,
        parseHTML: (element) => element.getAttribute("data-page-locale"),
        renderHTML: (attributes) => {
          if (!attributes["data-page-locale"]) {
            return {};
          }
          return { "data-page-locale": attributes["data-page-locale"] };
        },
      },
    };
  },

  parseHTML() {
    const parentRules =
      typeof this.parent === "function" ? this.parent() || [] : [];

    return [
      { tag: 'a[data-cms-link-type="page"]' },
      { tag: "a[data-page-id]" },
      ...parentRules,
    ];
  },

  renderHTML({ HTMLAttributes }) {
    const isCmsInternalPage =
      HTMLAttributes["data-cms-link-type"] === "page" ||
      Boolean(HTMLAttributes["data-page-id"]);

    if (isCmsInternalPage) {
      return [
        "a",
        mergeAttributes(this.options.HTMLAttributes, HTMLAttributes),
        0,
      ];
    }

    if (
      !this.options.isAllowedUri(HTMLAttributes.href, {
        defaultValidate: (href) => Boolean(href),
        protocols: this.options.protocols,
        defaultProtocol: this.options.defaultProtocol,
      })
    ) {
      return [
        "a",
        mergeAttributes(this.options.HTMLAttributes, {
          ...HTMLAttributes,
          href: "",
        }),
        0,
      ];
    }

    return [
      "a",
      mergeAttributes(this.options.HTMLAttributes, HTMLAttributes),
      0,
    ];
  },
});
