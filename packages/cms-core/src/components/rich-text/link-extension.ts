import { Link } from "@tiptap/extension-link";

/**
 * Custom Tiptap Link mark extension that registers and preserves internal CMS
 * metadata attributes: data-cms-link-type, data-page-id, and data-page-locale.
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
});
