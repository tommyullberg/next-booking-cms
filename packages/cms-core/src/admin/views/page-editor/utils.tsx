import React from "react";
import {
  LayoutTemplate,
  FileText,
  Maximize2,
  CircleDot,
  Box,
} from "lucide-react";

export function getTemplateIcon(templateId: string) {
  switch (templateId.toLowerCase()) {
    case "startpage":
      return LayoutTemplate;
    case "booking-unit":
    case "booking":
      return Box;
    case "booking-overview":
      return Maximize2;
    case "contact":
      return CircleDot;
    case "article":
    default:
      return FileText;
  }
}

export function CharacterCounter({
  current,
  limit,
}: {
  current: number;
  limit: number;
}) {
  const isOver = current > limit;
  return (
    <span
      className={`text-[10px] font-mono ${
        isOver
          ? "text-amber-400 font-semibold"
          : current > limit * 0.85
          ? "text-sky-400"
          : "text-slate-500"
      }`}
    >
      {current} / {limit}
    </span>
  );
}

export function getLanguageGridClass(
  layout: "stacked" | "columns",
  count: number
): string {
  if (layout !== "columns" || count <= 1) {
    return "space-y-2";
  }
  return "grid grid-cols-1 sm:grid-cols-2 gap-3";
}

export function shouldShowLayoutToggle(
  field: "pageTitle" | "linkText" | "urlSlug" | "metaTitle" | "metaDescription",
  options: {
    activeLanguagesCount: number;
    slugMode?: "same" | "separate";
    isHomepage?: boolean;
  }
): boolean {
  if (options.activeLanguagesCount < 2) {
    return false;
  }
  if (field === "urlSlug") {
    if (options.isHomepage || options.slugMode === "same") {
      return false;
    }
    return options.slugMode === "separate";
  }
  return true;
}

