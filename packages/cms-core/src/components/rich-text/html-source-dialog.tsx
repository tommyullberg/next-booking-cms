"use client";

import React, { useState, useEffect } from "react";
import { Code, Check, X } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
  Button,
  Textarea,
  Label,
} from "@cms/components/ui";
import { sanitizeRichTextHtml } from "./sanitizer";

export interface HtmlSourceDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  initialHtml: string;
  onSave: (sanitizedHtml: string) => void;
  adminLanguage?: "sv" | "en";
}

export function HtmlSourceDialog({
  open,
  onOpenChange,
  initialHtml,
  onSave,
  adminLanguage = "en",
}: HtmlSourceDialogProps) {
  const [sourceCode, setSourceCode] = useState(initialHtml);
  const isSv = adminLanguage === "sv";

  useEffect(() => {
    if (open) {
      setSourceCode(initialHtml);
    }
  }, [open, initialHtml]);

  const handleSave = () => {
    // Crucial security requirement: always sanitize HTML before applying it back to editor
    const sanitized = sanitizeRichTextHtml(sourceCode);
    onSave(sanitized);
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl bg-slate-900 border-slate-800 text-slate-100 sm:rounded-2xl">
        <DialogHeader>
          <div className="flex items-center gap-2">
            <Code className="w-4 h-4 text-sky-400" />
            <DialogTitle className="text-sm font-semibold text-slate-100">
              {isSv ? "Redigera HTML-källkod" : "Edit HTML Source"}
            </DialogTitle>
          </div>
          <DialogDescription className="text-xs text-slate-400">
            {isSv
              ? "Inspektera och redigera HTML direkt. Otillåtna taggar och osäkra skript saneras automatiskt vid sparning."
              : "Inspect and edit HTML source directly. Disallowed tags and unsafe scripts will be sanitized upon saving."}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-2 py-2">
          <Label htmlFor="html-source-textarea" className="text-xs text-slate-300 font-medium">
            HTML
          </Label>
          <Textarea
            id="html-source-textarea"
            value={sourceCode}
            onChange={(e) => setSourceCode(e.target.value)}
            rows={12}
            className="font-mono text-xs bg-slate-950 border-slate-800 text-slate-200 focus-visible:ring-sky-500 rounded-xl resize-y"
            placeholder="<p>...</p>"
          />
        </div>

        <DialogFooter className="flex items-center justify-end gap-2 pt-2 border-t border-slate-800/80">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => onOpenChange(false)}
            className="text-slate-400 hover:text-slate-200 hover:bg-slate-800"
          >
            <X className="w-3.5 h-3.5 mr-1" />
            {isSv ? "Avbryt" : "Cancel"}
          </Button>
          <Button
            type="button"
            variant="default"
            size="sm"
            onClick={handleSave}
            className="bg-sky-600 hover:bg-sky-500 text-white font-medium"
          >
            <Check className="w-3.5 h-3.5 mr-1" />
            {isSv ? "Tillämpa HTML" : "Apply HTML"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
