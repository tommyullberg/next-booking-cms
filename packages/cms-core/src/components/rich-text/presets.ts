import {
  RichTextToolbarAction,
  RichTextToolbarConfig,
  RichTextToolbarPreset,
} from "./types";

export const TOOLBAR_PRESETS: Record<
  RichTextToolbarPreset,
  readonly RichTextToolbarAction[]
> = {
  minimal: ["bold", "italic", "link", "clearMarks", "html"],
  standard: [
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
  ],
  full: [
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
  ],
};

const VALID_ACTIONS = new Set<RichTextToolbarAction>([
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

/**
 * Resolves a toolbar configuration to an array of valid toolbar actions.
 * Enforces that "h1" is NEVER included even if requested in a custom array.
 * Filters out invalid/unsupported actions safely.
 */
export function resolveToolbarActions(
  config?: RichTextToolbarConfig
): RichTextToolbarAction[] {
  if (!config) {
    return [...TOOLBAR_PRESETS.standard];
  }

  if (typeof config === "string") {
    const preset = TOOLBAR_PRESETS[config];
    return preset ? [...preset] : [...TOOLBAR_PRESETS.standard];
  }

  if (Array.isArray(config)) {
    // Filter to only known valid actions, strictly excluding any "h1" or unknown tokens
    return config.filter(
      (item): item is RichTextToolbarAction =>
        (item as string) !== "h1" && VALID_ACTIONS.has(item)
    );
  }

  return [...TOOLBAR_PRESETS.standard];
}
