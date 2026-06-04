"use client";

import React from "react";
import { Rows3, Columns3 } from "lucide-react";
import { cn } from "@cms/utils/cn";
import { FieldLayoutMode, PageEditorFieldKey } from "../types";

export interface FieldLayoutToggleProps {
  field: PageEditorFieldKey;
  value: FieldLayoutMode;
  onChange: (mode: FieldLayoutMode) => void;
  adminLanguage?: "sv" | "en";
  className?: string;
}

export function FieldLayoutToggle({
  field,
  value,
  onChange,
  adminLanguage = "en",
  className,
}: FieldLayoutToggleProps) {
  const isSv = adminLanguage === "sv";

  const stackedTitle = isSv ? "Staplad vy (ett språk per rad)" : "Stacked layout (one language per row)";
  const columnsTitle = isSv ? "Kolumnvy (språk sida vid sida)" : "Columns layout (languages side-by-side)";

  return (
    <div
      role="group"
      aria-label={isSv ? "Layoutinställning för språkfält" : "Language field layout"}
      className={cn(
        "inline-flex items-center rounded-lg border border-slate-800 bg-slate-950/80 p-0.5 gap-0.5",
        className
      )}
    >
      <button
        type="button"
        onClick={() => onChange("stacked")}
        aria-pressed={value === "stacked"}
        title={stackedTitle}
        aria-label={`${isSv ? "Välj staplad vy för" : "Select stacked layout for"} ${field}`}
        className={cn(
          "inline-flex items-center justify-center rounded-md p-1 transition-colors focus:outline-none focus:ring-1 focus:ring-sky-500",
          value === "stacked"
            ? "bg-sky-600 text-white shadow-sm"
            : "text-slate-400 hover:text-slate-200 hover:bg-slate-800/60"
        )}
      >
        <Rows3 className="w-3.5 h-3.5" />
      </button>

      <button
        type="button"
        onClick={() => onChange("columns")}
        aria-pressed={value === "columns"}
        title={columnsTitle}
        aria-label={`${isSv ? "Välj kolumnvy för" : "Select columns layout for"} ${field}`}
        className={cn(
          "inline-flex items-center justify-center rounded-md p-1 transition-colors focus:outline-none focus:ring-1 focus:ring-sky-500",
          value === "columns"
            ? "bg-sky-600 text-white shadow-sm"
            : "text-slate-400 hover:text-slate-200 hover:bg-slate-800/60"
        )}
      >
        <Columns3 className="w-3.5 h-3.5" />
      </button>
    </div>
  );
}
