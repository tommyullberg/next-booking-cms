"use client";

import React, { useState, useEffect } from "react";
import { useEditor, EditorContent } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import Underline from "@tiptap/extension-underline";
import Placeholder from "@tiptap/extension-placeholder";
import { SelectionBookmark } from "@tiptap/pm/state";
import { cn } from "@cms/utils/cn";
import { RichTextEditorProps } from "./types";
import { resolveToolbarActions } from "./presets";
import { RichTextToolbar } from "./toolbar";
import { HtmlSourceDialog } from "./html-source-dialog";
import { CustomLink } from "./link-extension";
import { SmartLinkModal } from "./smart-link-modal";
import { SmartLinkData, SmartLinkType } from "./link-types";

export function RichTextEditor({
  content,
  onChange,
  toolbar = "standard",
  placeholder,
  className,
  editable = true,
  onOpenLinkDialog,
  adminLanguage = "en",
  editorLocale,
  locale,
  pageLinkMap,
}: RichTextEditorProps) {
  const activeEditorLocale = editorLocale || locale;
  const [htmlDialogOpen, setHtmlDialogOpen] = useState(false);
  const [linkDialogOpen, setLinkDialogOpen] = useState(false);
  const [linkBookmark, setLinkBookmark] = useState<{
    bookmark: SelectionBookmark;
    selectedText: string;
  } | null>(null);
  const [initialLinkData, setInitialLinkData] = useState<SmartLinkData | null>(null);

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
      CustomLink.configure({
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

  const handleOpenLinkDialog = () => {
    if (onOpenLinkDialog) {
      onOpenLinkDialog();
      return;
    }
    if (!editor) return;

    // If inside an existing link mark, extend selection to cover the entire link
    if (editor.isActive("link") && editor.state.selection.empty) {
      editor.commands.extendMarkRange("link");
    }

    const { from, to, empty } = editor.state.selection;
    const selectedText = empty ? "" : editor.state.doc.textBetween(from, to, " ");
    const bookmark = editor.state.selection.getBookmark();

    let existingLink: SmartLinkData | null = null;
    if (editor.isActive("link")) {
      const attrs = editor.getAttributes("link");
      const linkType: SmartLinkType =
        attrs["data-cms-link-type"] === "page"
          ? "page"
          : attrs.href?.startsWith("mailto:")
          ? "email"
          : attrs.href?.startsWith("tel:")
          ? "phone"
          : "url";

      existingLink = {
        href: attrs.href || "",
        text: selectedText,
        linkType,
        target: attrs.target === "_self" ? "_self" : "_blank",
        pageId: attrs["data-page-id"] ? Number(attrs["data-page-id"]) : undefined,
        pageLocale: attrs["data-page-locale"] || undefined,
      };
    } else {
      existingLink = {
        href: "",
        text: selectedText,
        linkType: "page",
      };
    }

    setLinkBookmark({ bookmark, selectedText });
    setInitialLinkData(existingLink);
    setLinkDialogOpen(true);
  };

  const handleSaveSmartLink = (data: SmartLinkData) => {
    if (!editor || !linkBookmark) return;

    // 1. Restore selection from ProseMirror bookmark
    const resolvedSelection = linkBookmark.bookmark.resolve(editor.state.doc);
    const { from, to } = resolvedSelection;

    // 2. Prepare attributes
    const linkAttrs: Record<string, any> = {
      href: data.href,
    };

    if (data.linkType === "page" && data.pageId && data.pageLocale) {
      linkAttrs["data-cms-link-type"] = "page";
      linkAttrs["data-page-id"] = String(data.pageId);
      linkAttrs["data-page-locale"] = data.pageLocale;
      linkAttrs.target = null;
      linkAttrs.rel = null;
    } else if (data.linkType === "url") {
      linkAttrs.target = data.target === "_self" ? "_self" : "_blank";
      linkAttrs.rel =
        linkAttrs.target === "_blank" ? "noopener noreferrer" : null;
      linkAttrs["data-cms-link-type"] = null;
      linkAttrs["data-page-id"] = null;
      linkAttrs["data-page-locale"] = null;
    } else {
      // email or phone
      linkAttrs.target = null;
      linkAttrs.rel = null;
      linkAttrs["data-cms-link-type"] = null;
      linkAttrs["data-page-id"] = null;
      linkAttrs["data-page-locale"] = null;
    }

    const currentDocText =
      from < to ? editor.state.doc.textBetween(from, to, " ") : "";
    const finalLinkText = data.text.trim() || currentDocText || data.href;

    editor
      .chain()
      .focus()
      .setTextSelection({ from, to })
      .insertContent({
        type: "text",
        text: finalLinkText,
        marks: [
          {
            type: "link",
            attrs: linkAttrs,
          },
        ],
      })
      .run();

    setLinkDialogOpen(false);
    setLinkBookmark(null);
    setInitialLinkData(null);
  };

  const handleRemoveSmartLink = () => {
    if (!editor || !linkBookmark) return;

    const resolvedSelection = linkBookmark.bookmark.resolve(editor.state.doc);
    const { from, to } = resolvedSelection;

    editor
      .chain()
      .focus()
      .setTextSelection({ from, to })
      .unsetLink()
      .run();

    setLinkDialogOpen(false);
    setLinkBookmark(null);
    setInitialLinkData(null);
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
          onOpenLinkDialog={handleOpenLinkDialog}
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

      <SmartLinkModal
        open={linkDialogOpen}
        onOpenChange={(open) => {
          setLinkDialogOpen(open);
          if (!open) {
            setLinkBookmark(null);
            setInitialLinkData(null);
          }
        }}
        initialData={initialLinkData}
        pages={pageLinkMap ? Object.values(pageLinkMap) : undefined}
        adminLanguage={adminLanguage}
        activeEditorLocale={activeEditorLocale}
        onSave={handleSaveSmartLink}
        onRemove={initialLinkData?.href ? handleRemoveSmartLink : undefined}
      />
    </div>
  );
}
