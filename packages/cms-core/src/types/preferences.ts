export type FieldLayoutMode = "stacked" | "columns";

export type PageEditorFieldKey =
  | "pageTitle"
  | "linkText"
  | "urlSlug"
  | "metaTitle"
  | "metaDescription";

export interface PageEditorFieldLayouts {
  pageTitle: FieldLayoutMode;
  linkText: FieldLayoutMode;
  urlSlug: FieldLayoutMode;
  metaTitle: FieldLayoutMode;
  metaDescription: FieldLayoutMode;
}

export interface AdminPreferences {
  pageEditor?: {
    fieldLayouts?: Partial<PageEditorFieldLayouts>;
    [key: string]: unknown;
  };
  [key: string]: unknown;
}

export const DEFAULT_PAGE_EDITOR_FIELD_LAYOUTS: PageEditorFieldLayouts = {
  pageTitle: "stacked",
  linkText: "stacked",
  urlSlug: "stacked",
  metaTitle: "stacked",
  metaDescription: "stacked",
};

export const PAGE_EDITOR_FIELD_KEYS: readonly PageEditorFieldKey[] = [
  "pageTitle",
  "linkText",
  "urlSlug",
  "metaTitle",
  "metaDescription",
] as const;

/**
 * Safely parses and normalizes PageEditorFieldLayouts from an arbitrary administrator preferences object.
 * Falls back to DEFAULT_PAGE_EDITOR_FIELD_LAYOUTS for any missing or invalid key.
 */
export function parsePageEditorFieldLayouts(
  preferences: unknown
): PageEditorFieldLayouts {
  const result: PageEditorFieldLayouts = { ...DEFAULT_PAGE_EDITOR_FIELD_LAYOUTS };
  if (!preferences || typeof preferences !== "object" || Array.isArray(preferences)) {
    return result;
  }
  const prefs = preferences as Record<string, unknown>;
  const pageEditor = prefs.pageEditor;
  if (!pageEditor || typeof pageEditor !== "object" || Array.isArray(pageEditor)) {
    return result;
  }
  const fieldLayouts = (pageEditor as Record<string, unknown>).fieldLayouts;
  if (!fieldLayouts || typeof fieldLayouts !== "object" || Array.isArray(fieldLayouts)) {
    return result;
  }
  const layouts = fieldLayouts as Record<string, unknown>;
  for (const key of PAGE_EDITOR_FIELD_KEYS) {
    const val = layouts[key];
    if (val === "stacked" || val === "columns") {
      result[key] = val;
    }
  }
  return result;
}

/**
 * Deep merges an incoming administrator preferences patch into existing preferences,
 * preserving all unrelated root keys and other pageEditor keys while validating fieldLayouts.
 */
export function mergeAdminPreferences(
  existing: unknown,
  patch: Record<string, unknown>
): Record<string, unknown> {
  const base: Record<string, unknown> =
    existing && typeof existing === "object" && !Array.isArray(existing)
      ? { ...(existing as Record<string, unknown>) }
      : {};

  const result: Record<string, unknown> = { ...base };

  for (const [key, value] of Object.entries(patch)) {
    if (key === "pageEditor") {
      const basePageEditor: Record<string, unknown> =
        base.pageEditor && typeof base.pageEditor === "object" && !Array.isArray(base.pageEditor)
          ? { ...(base.pageEditor as Record<string, unknown>) }
          : {};

      const patchPageEditor =
        value && typeof value === "object" && !Array.isArray(value)
          ? (value as Record<string, unknown>)
          : {};

      const baseLayouts: Record<string, unknown> =
        basePageEditor.fieldLayouts &&
        typeof basePageEditor.fieldLayouts === "object" &&
        !Array.isArray(basePageEditor.fieldLayouts)
          ? { ...(basePageEditor.fieldLayouts as Record<string, unknown>) }
          : {};

      const patchLayouts =
        patchPageEditor.fieldLayouts &&
        typeof patchPageEditor.fieldLayouts === "object" &&
        !Array.isArray(patchPageEditor.fieldLayouts)
          ? (patchPageEditor.fieldLayouts as Record<string, unknown>)
          : {};

      const validatedLayouts: Record<string, FieldLayoutMode> = {};
      for (const [fKey, fVal] of Object.entries(patchLayouts)) {
        if (PAGE_EDITOR_FIELD_KEYS.includes(fKey as PageEditorFieldKey)) {
          if (fVal === "stacked" || fVal === "columns") {
            validatedLayouts[fKey] = fVal;
          }
        }
      }

      result.pageEditor = {
        ...basePageEditor,
        ...patchPageEditor,
        fieldLayouts: {
          ...baseLayouts,
          ...validatedLayouts,
        },
      };
    } else {
      result[key] = value;
    }
  }

  return result;
}
