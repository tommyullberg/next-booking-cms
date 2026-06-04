"use client";

import { useState, useCallback, useEffect } from "react";
import {
  FieldLayoutMode,
  PageEditorFieldKey,
  PageEditorFieldLayouts,
  DEFAULT_PAGE_EDITOR_FIELD_LAYOUTS,
  parsePageEditorFieldLayouts,
} from "../types";

export interface UsePageEditorFieldLayoutsOptions {
  initialLayouts?: Partial<PageEditorFieldLayouts>;
  persistEndpoint?: string;
}

export function usePageEditorFieldLayouts({
  initialLayouts,
  persistEndpoint = "/api/cms/administrators/preferences",
}: UsePageEditorFieldLayoutsOptions = {}) {
  const [fieldLayouts, setFieldLayouts] = useState<PageEditorFieldLayouts>(() => {
    return {
      ...DEFAULT_PAGE_EDITOR_FIELD_LAYOUTS,
      ...(initialLayouts ? parsePageEditorFieldLayouts({ pageEditor: { fieldLayouts: initialLayouts } }) : {}),
    };
  });

  // If initialLayouts changes from outside (e.g. fresh SSR data), sync it
  useEffect(() => {
    if (initialLayouts) {
      setFieldLayouts((prev) => ({
        ...prev,
        ...parsePageEditorFieldLayouts({ pageEditor: { fieldLayouts: initialLayouts } }),
      }));
    }
  }, [initialLayouts]);

  const setLayout = useCallback(
    (field: PageEditorFieldKey, mode: FieldLayoutMode) => {
      // Optimistic update
      setFieldLayouts((prev) => {
        if (prev[field] === mode) return prev;
        return {
          ...prev,
          [field]: mode,
        };
      });

      // Persist to server asynchronously
      fetch(persistEndpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          pageEditor: {
            fieldLayouts: {
              [field]: mode,
            },
          },
        }),
      }).catch((err) => {
        console.warn("[cms-core] Failed to persist page editor layout preference:", err);
      });
    },
    [persistEndpoint]
  );

  return {
    fieldLayouts,
    setLayout,
    setFieldLayouts,
  };
}
