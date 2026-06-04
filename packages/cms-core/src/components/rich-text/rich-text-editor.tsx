"use client";

import React, { useState, useEffect } from "react";
import { useEditor, EditorContent } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import Underline from "@tiptap/extension-underline";
import Link from "@tiptap/extension-link";
import Placeholder from "@tiptap/extension-placeholder";
import { cn } from "@cms/utils/cn";
import { RichTextEditorProps } from "./types";
import { resolveToolbarActions } from "./presets";
import { RichTextToolbar } from "./toolbar";
import { HtmlSourceDialog } from "./html-source-dialog";

export function RichTextEditor({
  content,
  onChange,
  toolbar = "standard",
  placeholder,
  className,
  editable = true,
  onOpenLinkDialog,
  adminLanguage = "en",
}: RichTextEditorProps) {
  const [htmlDialogOpen, setHtmlDialogOpen] = useState(false);
  const actions = resolveToolbarActions(toolbar);

  const editor = useEditor({
    extensions: [
      StarterKit.configure({
        // Enforce that H1 is NEVER available in headings
        heading: {
          levels: [2, 3, 4],
        },
      }),
      Underline,
      Link.configure({
        openOnClick: false,
        HTMLAttributes: {
          rel: "noopener noreferrer",
        },
      }),
      Placeholder.configure({
        placeholder:
          placeholder ||
          (adminLanguage === "sv" ? "Skriv innehåll här..." : "Write content here..."),
      }),
    ],
    content: content || "",
    editable,
    immediatelyRender: false,
    editorProps: {
      attributes: {
        class:
          "cms-rich-text cms-rich-text-admin min-h-[140px] px-3.5 py-3 focus:outline-none focus-visible:outline-none text-xs text-slate-100",
      },
    },
    onUpdate: ({ editor: ed }) => {
      const html = ed.getHTML();
      // If editor is empty (<p></p>), pass empty string
      const normalized = ed.isEmpty ? "" : html;
      onChange?.(normalized);
    },
  });

  // Sync external content changes if editor is not focused
  useEffect(() => {
    if (editor && !editor.isFocused && content !== undefined) {
      const currentHtml = editor.getHTML();
      const nextHtml = content || "";
      if (currentHtml !== nextHtml) {
        editor.commands.setContent(nextHtml, { emitUpdate: false });
      }
    }
  }, [content, editor]);

  // Sync editable prop dynamically
  useEffect(() => {
    if (editor && editor.isEditable !== editable) {
      editor.setEditable(editable);
    }
  }, [editable, editor]);

  const handleHtmlSave = (sanitizedHtml: string) => {
    if (editor) {
      editor.commands.setContent(sanitizedHtml, { emitUpdate: true });
      onChange?.(sanitizedHtml);
    }
  };

  return (
    <div
      className={cn(
        "flex flex-col rounded-xl border border-slate-800 bg-slate-950/90 overflow-hidden focus-within:border-sky-500/80 transition shadow-inner",
        className
      )}
    >
      {editable && actions.length > 0 && (
        <RichTextToolbar
          editor={editor}
          actions={actions}
          onOpenLinkDialog={onOpenLinkDialog}
          onOpenHtmlDialog={() => setHtmlDialogOpen(true)}
          adminLanguage={adminLanguage}
        />
      )}

      <div className="flex-1 overflow-y-auto">
        <EditorContent editor={editor} />
      </div>

      <HtmlSourceDialog
        open={htmlDialogOpen}
        onOpenChange={setHtmlDialogOpen}
        initialHtml={editor?.getHTML() || content || ""}
        onSave={handleHtmlSave}
        adminLanguage={adminLanguage}
      />
    </div>
  );
}
