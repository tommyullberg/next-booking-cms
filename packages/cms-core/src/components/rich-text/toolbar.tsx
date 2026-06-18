"use client";

import React from "react";
import { type Editor } from "@tiptap/react";
import {
  Bold,
  Italic,
  Underline as UnderlineIcon,
  Strikethrough,
  Heading2,
  Heading3,
  Heading4,
  List,
  ListOrdered,
  Quote,
  Minus,
  Link2,
  RemoveFormatting,
  Code,
} from "lucide-react";
import { cn } from "@cms/utils/cn";
import { RichTextToolbarAction } from "./types";

export interface RichTextToolbarProps {
  editor: Editor | null;
  actions: RichTextToolbarAction[];
  onOpenLinkDialog?: () => void;
  onOpenHtmlDialog?: () => void;
  adminLanguage?: "sv" | "en";
}

interface ActionMeta {
  label: (isSv: boolean) => string;
  icon: React.ComponentType<{ className?: string }>;
  isActive: (editor: Editor) => boolean;
  execute: (
    editor: Editor,
    helpers: { onOpenLinkDialog?: () => void; onOpenHtmlDialog?: () => void }
  ) => void;
}

const ACTION_DEFINITIONS: Record<RichTextToolbarAction, ActionMeta> = {
  h2: {
    label: (isSv) => (isSv ? "Rubrik 2" : "Heading 2"),
    icon: Heading2,
    isActive: (ed) => ed.isActive("heading", { level: 2 }),
    execute: (ed) => ed.chain().focus().toggleHeading({ level: 2 }).run(),
  },
  h3: {
    label: (isSv) => (isSv ? "Rubrik 3" : "Heading 3"),
    icon: Heading3,
    isActive: (ed) => ed.isActive("heading", { level: 3 }),
    execute: (ed) => ed.chain().focus().toggleHeading({ level: 3 }).run(),
  },
  h4: {
    label: (isSv) => (isSv ? "Rubrik 4" : "Heading 4"),
    icon: Heading4,
    isActive: (ed) => ed.isActive("heading", { level: 4 }),
    execute: (ed) => ed.chain().focus().toggleHeading({ level: 4 }).run(),
  },
  bold: {
    label: (isSv) => (isSv ? "Fetstil" : "Bold"),
    icon: Bold,
    isActive: (ed) => ed.isActive("bold"),
    execute: (ed) => ed.chain().focus().toggleBold().run(),
  },
  italic: {
    label: (isSv) => (isSv ? "Kursiv" : "Italic"),
    icon: Italic,
    isActive: (ed) => ed.isActive("italic"),
    execute: (ed) => ed.chain().focus().toggleItalic().run(),
  },
  underline: {
    label: (isSv) => (isSv ? "Understruken" : "Underline"),
    icon: UnderlineIcon,
    isActive: (ed) => ed.isActive("underline"),
    execute: (ed) => ed.chain().focus().toggleUnderline().run(),
  },
  strike: {
    label: (isSv) => (isSv ? "Genomstruken" : "Strikethrough"),
    icon: Strikethrough,
    isActive: (ed) => ed.isActive("strike"),
    execute: (ed) => ed.chain().focus().toggleStrike().run(),
  },
  bulletList: {
    label: (isSv) => (isSv ? "Punktlista" : "Bullet list"),
    icon: List,
    isActive: (ed) => ed.isActive("bulletList"),
    execute: (ed) => ed.chain().focus().toggleBulletList().run(),
  },
  orderedList: {
    label: (isSv) => (isSv ? "Numrerad lista" : "Numbered list"),
    icon: ListOrdered,
    isActive: (ed) => ed.isActive("orderedList"),
    execute: (ed) => ed.chain().focus().toggleOrderedList().run(),
  },
  blockquote: {
    label: (isSv) => (isSv ? "Citatblock" : "Blockquote"),
    icon: Quote,
    isActive: (ed) => ed.isActive("blockquote"),
    execute: (ed) => ed.chain().focus().toggleBlockquote().run(),
  },
  horizontalRule: {
    label: (isSv) => (isSv ? "Vågrät linje" : "Horizontal rule"),
    icon: Minus,
    isActive: () => false,
    execute: (ed) => ed.chain().focus().setHorizontalRule().run(),
  },
  link: {
    label: (isSv) => (isSv ? "Länk" : "Link"),
    icon: Link2,
    isActive: (ed) => ed.isActive("link"),
    execute: (ed, { onOpenLinkDialog }) => {
      if (onOpenLinkDialog) {
        onOpenLinkDialog();
      } else {
        // Fallback for Phase 1 prompt if dialog not provided
        if (ed.isActive("link")) {
          ed.chain().focus().unsetLink().run();
        } else {
          const url = window.prompt("URL:");
          if (url) {
            ed.chain().focus().setLink({ href: url }).run();
          }
        }
      }
    },
  },
  clearMarks: {
    label: (isSv) => (isSv ? "Rensa formatering" : "Clear formatting"),
    icon: RemoveFormatting,
    isActive: () => false,
    execute: (ed) => ed.chain().focus().unsetAllMarks().clearNodes().run(),
  },
  html: {
    label: (isSv) => (isSv ? "Källkod (HTML)" : "Source code (HTML)"),
    icon: Code,
    isActive: () => false,
    execute: (_ed, { onOpenHtmlDialog }) => {
      if (onOpenHtmlDialog) {
        onOpenHtmlDialog();
      }
    },
  },
};

export function RichTextToolbar({
  editor,
  actions,
  onOpenLinkDialog,
  onOpenHtmlDialog,
  adminLanguage = "en",
}: RichTextToolbarProps) {
  if (!editor) {
    return null;
  }

  const isSv = adminLanguage === "sv";

  return (
    <div
      role="toolbar"
      aria-label={isSv ? "Verktygsfält för textformatering" : "Rich text formatting toolbar"}
      className="flex flex-wrap items-center gap-1 p-1.5 bg-slate-900 border-b border-slate-800 rounded-t-xl text-slate-300 select-none"
    >
      {actions.map((action) => {
        const meta = ACTION_DEFINITIONS[action];
        if (!meta) return null;

        const Icon = meta.icon;
        const active = meta.isActive(editor);
        const label = meta.label(isSv);

        return (
          <button
            key={action}
            type="button"
            title={label}
            aria-label={label}
            aria-pressed={active}
            onClick={() =>
              meta.execute(editor, { onOpenLinkDialog, onOpenHtmlDialog })
            }
            className={cn(
              "inline-flex items-center justify-center w-7 h-7 rounded-lg text-xs font-medium transition focus:outline-none focus-visible:ring-1 focus-visible:ring-sky-500",
              active
                ? "bg-sky-500/20 text-sky-300 border border-sky-500/40"
                : "text-slate-400 hover:text-slate-200 hover:bg-slate-800 border border-transparent"
            )}
          >
            <Icon className="w-3.5 h-3.5" />
          </button>
        );
      })}
    </div>
  );
}
