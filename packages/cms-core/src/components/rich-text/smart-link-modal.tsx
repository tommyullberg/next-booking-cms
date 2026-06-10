"use client";

import React, { useState, useEffect, useMemo } from "react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
  Button,
  Input,
  Label,
  Tabs,
  TabsList,
  TabsTrigger,
  TabsContent,
  FlagIcon,
} from "@cms/components/ui";
import { Globe, FileText, Trash2, Search, ExternalLink, Mail, Phone } from "lucide-react";
import { PageLinkItem, SmartLinkData, SmartLinkType } from "./link-types";
import { isSafeUrl } from "./sanitizer";
import { computeFallbackLinkText } from "./link-resolver";

export interface SmartLinkModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  initialData?: SmartLinkData | null;
  pages?: PageLinkItem[];
  adminLanguage?: "sv" | "en";
  activeEditorLocale?: string;
  onSave: (data: SmartLinkData) => void;
  onRemove?: () => void;
}

export function SmartLinkModal({
  open,
  onOpenChange,
  initialData,
  pages: propPages,
  adminLanguage = "sv",
  activeEditorLocale,
  onSave,
  onRemove,
}: SmartLinkModalProps) {
  const isSv = adminLanguage === "sv";

  // Tab mode: internal CMS page vs external/contact
  const [tab, setTab] = useState<"internal" | "external">("internal");

  // Internal page state
  const [pages, setPages] = useState<PageLinkItem[]>(propPages || []);
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedPageId, setSelectedPageId] = useState<number | null>(null);
  const [selectedLocale, setSelectedLocale] = useState<string>("");

  // External / contact state
  const [externalType, setExternalType] = useState<"url" | "email" | "phone">("url");
  const [urlValue, setUrlValue] = useState("");
  const [emailValue, setEmailValue] = useState("");
  const [phoneValue, setPhoneValue] = useState("");
  const [openInNewTab, setOpenInNewTab] = useState(true);

  // Common link text
  const [linkText, setLinkText] = useState("");
  const [hasManuallyEditedText, setHasManuallyEditedText] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Load pages from props or API if not provided
  useEffect(() => {
    if (propPages && propPages.length > 0) {
      setPages(propPages);
      return;
    }
    if (open) {
      fetch("/api/cms/pages/links")
        .then((res) => (res.ok ? res.json() : null))
        .then((data) => {
          if (data && typeof data === "object") {
            const list: PageLinkItem[] = Array.isArray(data)
              ? data
              : Object.values(data);
            setPages(list);
          }
        })
        .catch(() => {});
    }
  }, [open, propPages]);

  // Initialize or reset form state when modal opens
  useEffect(() => {
    if (!open) {
      setError(null);
      return;
    }

    setError(null);
    setSearchQuery("");
    setHasManuallyEditedText(Boolean(initialData?.text));
    setLinkText(initialData?.text || "");

    if (initialData?.linkType === "page" && initialData.pageId) {
      setTab("internal");
      setSelectedPageId(Number(initialData.pageId));
      setSelectedLocale(initialData.pageLocale || activeEditorLocale || "");
    } else if (
      initialData?.linkType === "email" ||
      initialData?.href?.startsWith("mailto:")
    ) {
      setTab("external");
      setExternalType("email");
      setEmailValue(initialData.href.replace(/^mailto:/i, ""));
    } else if (
      initialData?.linkType === "phone" ||
      initialData?.href?.startsWith("tel:")
    ) {
      setTab("external");
      setExternalType("phone");
      setPhoneValue(initialData.href.replace(/^tel:/i, ""));
    } else if (initialData?.href) {
      setTab("external");
      setExternalType("url");
      setUrlValue(initialData.href);
      setOpenInNewTab(initialData.target !== "_self");
    } else {
      // Default new link
      setTab("internal");
      setSelectedPageId(null);
      setSelectedLocale(activeEditorLocale || "");
      setExternalType("url");
      setUrlValue("");
      setEmailValue("");
      setPhoneValue("");
      setOpenInNewTab(true);
    }
  }, [open, initialData, activeEditorLocale]);

  // Selected page object
  const selectedPage = useMemo(() => {
    if (!selectedPageId) return null;
    return pages.find((p) => Number(p.id) === Number(selectedPageId)) || null;
  }, [pages, selectedPageId]);

  // Active languages for the selected page without hardcoding Swedish
  const pageActiveLanguages = useMemo(() => {
    if (!selectedPage) return [];
    if (Array.isArray(selectedPage.active_languages) && selectedPage.active_languages.length > 0) {
      return selectedPage.active_languages;
    }
    if (selectedPage.translations && selectedPage.translations.length > 0) {
      return selectedPage.translations.map((t) => t.locale);
    }
    return activeEditorLocale ? [activeEditorLocale] : [];
  }, [selectedPage, activeEditorLocale]);

  // When a page is selected, ensure a valid target locale is selected:
  // If activeEditorLocale is active on the page, prefer it. Otherwise pick the first active language.
  useEffect(() => {
    if (!selectedPage) return;
    if (pageActiveLanguages.length > 0 && !pageActiveLanguages.includes(selectedLocale)) {
      if (activeEditorLocale && pageActiveLanguages.includes(activeEditorLocale)) {
        setSelectedLocale(activeEditorLocale);
      } else {
        setSelectedLocale(pageActiveLanguages[0]);
      }
    }
  }, [selectedPage, pageActiveLanguages, selectedLocale, activeEditorLocale]);

  // Link text fallback order when selecting an internal page
  const updateLinkTextForSelectedPage = (page: PageLinkItem, locale: string) => {
    if (hasManuallyEditedText && linkText.trim()) {
      return;
    }

    const defaultText = computeFallbackLinkText({
      selectedText: undefined,
      page,
      locale,
    });

    if (defaultText) {
      setLinkText(defaultText);
    }
  };

  const handleSelectPage = (page: PageLinkItem) => {
    setSelectedPageId(page.id);

    const activeLangs = Array.isArray(page.active_languages) && page.active_languages.length > 0
      ? page.active_languages
      : (page.translations?.map((t) => t.locale) || (activeEditorLocale ? [activeEditorLocale] : []));

    let targetLocale = selectedLocale;
    if (!activeLangs.includes(targetLocale)) {
      targetLocale = (activeEditorLocale && activeLangs.includes(activeEditorLocale))
        ? activeEditorLocale
        : (activeLangs[0] || activeEditorLocale || "");
      setSelectedLocale(targetLocale);
    }

    updateLinkTextForSelectedPage(page, targetLocale);
  };

  const handleSelectLocale = (locale: string) => {
    setSelectedLocale(locale);
    if (selectedPage) {
      updateLinkTextForSelectedPage(selectedPage, locale);
    }
  };

  // Filtered pages for internal search
  const filteredPages = useMemo(() => {
    const q = searchQuery.toLowerCase().trim();
    return pages
      .filter((p) => p.status === "PUBLISHED" || p.status === "NEW" || !p.status)
      .filter((p) => {
        if (!q) return true;
        const titleMatch = (p.page_title || "").toLowerCase().includes(q);
        const descMatch = (p.link_description || "").toLowerCase().includes(q);
        const slugMatch = (p.slug || "").toLowerCase().includes(q);
        const transMatch = (p.translations || []).some(
          (t) =>
            (t.page_title || "").toLowerCase().includes(q) ||
            (t.link_description || "").toLowerCase().includes(q) ||
            (t.slug || "").toLowerCase().includes(q)
        );
        return titleMatch || descMatch || slugMatch || transMatch;
      });
  }, [pages, searchQuery]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (tab === "internal") {
      if (!selectedPageId || !selectedPage) {
        setError(isSv ? "Välj en sida att länka till." : "Select a page to link to.");
        return;
      }
      if (!selectedLocale) {
        setError(isSv ? "Välj ett målspråk." : "Select a target locale.");
        return;
      }
      if (!pageActiveLanguages.includes(selectedLocale)) {
        setError(
          isSv
            ? "Det valda språket är inte aktivt för denna sida."
            : "The selected language is not active for this page."
        );
        return;
      }

      onSave({
        linkType: "page",
        pageId: selectedPage.id,
        pageLocale: selectedLocale,
        href: selectedPage.slug || `/${selectedPage.id}`,
        text: linkText.trim() || selectedPage.page_title,
      });
    } else {
      if (externalType === "url") {
        let cleanUrl = urlValue.trim();
        if (!cleanUrl) {
          setError(isSv ? "Ange en webbadress." : "Enter a URL.");
          return;
        }

        // Prevent protocol-relative URLs
        if (cleanUrl.startsWith("//")) {
          setError(
            isSv
              ? "Protokollrelativa adresser (//...) är inte tillåtna."
              : "Protocol-relative URLs (//...) are not permitted."
          );
          return;
        }

        // Auto-prefix https:// if no protocol is given
        if (!/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(cleanUrl)) {
          cleanUrl = `https://${cleanUrl}`;
        }

        if (!isSafeUrl(cleanUrl)) {
          setError(
            isSv
              ? "Ogiltig eller otillåten webbadress. Endast http: och https: tillåts."
              : "Invalid or unsafe URL. Only http: and https: are permitted."
          );
          return;
        }

        onSave({
          linkType: "url",
          href: cleanUrl,
          text: linkText.trim() || cleanUrl,
          target: openInNewTab ? "_blank" : "_self",
        });
      } else if (externalType === "email") {
        const cleanEmail = emailValue.trim().replace(/^mailto:/i, "");
        if (!cleanEmail || !cleanEmail.includes("@")) {
          setError(isSv ? "Ange en giltig e-postadress." : "Enter a valid email address.");
          return;
        }
        const mailtoHref = `mailto:${cleanEmail}`;
        onSave({
          linkType: "email",
          href: mailtoHref,
          text: linkText.trim() || cleanEmail,
        });
      } else if (externalType === "phone") {
        const cleanPhone = phoneValue.trim().replace(/^tel:/i, "");
        if (!cleanPhone) {
          setError(isSv ? "Ange ett telefonnummer." : "Enter a phone number.");
          return;
        }
        const telHref = `tel:${cleanPhone.replace(/\s+/g, "")}`;
        onSave({
          linkType: "phone",
          href: telHref,
          text: linkText.trim() || cleanPhone,
        });
      }
    }
  };

  const isEditingExisting = Boolean(initialData?.href);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-xl bg-slate-900 border-slate-800 text-slate-100 p-6 shadow-2xl">
        <DialogHeader>
          <DialogTitle className="text-lg font-semibold text-white">
            {isEditingExisting
              ? isSv
                ? "Redigera länk"
                : "Edit Link"
              : isSv
              ? "Infoga länk"
              : "Insert Link"}
          </DialogTitle>
          <DialogDescription className="text-xs text-slate-400">
            {isSv
              ? "Länka till en intern CMS-sida, en extern webbplats eller en kontaktlänk."
              : "Link to an internal CMS page, an external site, or a contact link."}
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-5 pt-2">
          {/* Main Mode Tabs */}
          <Tabs
            value={tab}
            onValueChange={(val) => setTab(val as "internal" | "external")}
            className="w-full"
          >
            <TabsList className="grid grid-cols-2 w-full bg-slate-800/80 p-1 rounded-lg">
              <TabsTrigger
                value="internal"
                className="flex items-center justify-center gap-2 text-xs py-1.5 data-[state=active]:bg-sky-600 data-[state=active]:text-white transition"
              >
                <FileText className="w-3.5 h-3.5" />
                {isSv ? "Intern CMS-sida" : "Internal CMS page"}
              </TabsTrigger>
              <TabsTrigger
                value="external"
                className="flex items-center justify-center gap-2 text-xs py-1.5 data-[state=active]:bg-sky-600 data-[state=active]:text-white transition"
              >
                <Globe className="w-3.5 h-3.5" />
                {isSv ? "Extern länk / Kontakt" : "External link / Contact"}
              </TabsTrigger>
            </TabsList>

            {/* TAB 1: Internal CMS page */}
            <TabsContent value="internal" className="space-y-4 pt-3 focus:outline-none">
              <div>
                <Label className="text-xs font-medium text-slate-300 mb-1.5 block">
                  {isSv ? "Sök och välj sida" : "Search and select page"}
                </Label>
                <div className="relative mb-2">
                  <Search className="w-3.5 h-3.5 absolute left-3 top-2.5 text-slate-500" />
                  <Input
                    type="text"
                    placeholder={isSv ? "Sök på sidtitel eller slug..." : "Search by page title or slug..."}
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="pl-9 h-8 text-xs bg-slate-950/80 border-slate-700 text-slate-200 placeholder:text-slate-500 focus-visible:ring-sky-500"
                  />
                </div>

                <div className="max-h-44 overflow-y-auto rounded-lg border border-slate-800 bg-slate-950/60 divide-y divide-slate-800/60">
                  {filteredPages.length === 0 ? (
                    <div className="p-3 text-center text-xs text-slate-500">
                      {isSv ? "Inga matchande sidor hittades." : "No matching pages found."}
                    </div>
                  ) : (
                    filteredPages.map((p) => {
                      const isSelected = selectedPageId === p.id;
                      const activeLangs = Array.isArray(p.active_languages) ? p.active_languages : ["sv"];
                      return (
                        <button
                          type="button"
                          key={p.id}
                          onClick={() => handleSelectPage(p)}
                          className={`w-full text-left p-2.5 flex items-center justify-between text-xs transition ${
                            isSelected
                              ? "bg-sky-500/20 text-sky-200 font-medium"
                              : "text-slate-300 hover:bg-slate-800/50"
                          }`}
                        >
                          <div className="min-w-0 pr-2">
                            <div className="truncate font-medium">{p.page_title}</div>
                            {p.link_description && (
                              <div className="text-[10px] text-slate-400 truncate">
                                {p.link_description}
                              </div>
                            )}
                          </div>
                          <div className="flex items-center gap-1 shrink-0">
                            {activeLangs.map((lang) => (
                              <span
                                key={lang}
                                className="px-1.5 py-0.5 rounded text-[9px] uppercase font-mono font-bold bg-slate-800 text-slate-400 border border-slate-700"
                              >
                                {lang}
                              </span>
                            ))}
                          </div>
                        </button>
                      );
                    })
                  )}
                </div>
              </div>

              {/* Explicit target locale selection */}
              {selectedPage && (
                <div className="bg-slate-950/40 p-3 rounded-lg border border-slate-800/80 space-y-1.5">
                  <Label className="text-xs font-medium text-slate-300 block">
                    {isSv
                      ? "Välj målspråk för den länkade sidan (obligatoriskt):"
                      : "Target language for linked page (required):"}
                  </Label>
                  <div className="flex flex-wrap gap-2 pt-1">
                    {pageActiveLanguages.map((lang) => {
                      const isSelected = selectedLocale === lang;
                      return (
                        <button
                          type="button"
                          key={lang}
                          onClick={() => handleSelectLocale(lang)}
                          className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium border transition ${
                            isSelected
                              ? "bg-sky-600 border-sky-500 text-white shadow-sm"
                              : "bg-slate-800/80 border-slate-700 text-slate-300 hover:bg-slate-700"
                          }`}
                        >
                          <FlagIcon code={lang} className="w-3.5 h-2.5 rounded-sm" />
                          <span className="uppercase font-mono font-bold">{lang}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </TabsContent>

            {/* TAB 2: External / Email / Phone */}
            <TabsContent value="external" className="space-y-4 pt-3 focus:outline-none">
              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  variant={externalType === "url" ? "default" : "outline"}
                  size="sm"
                  onClick={() => setExternalType("url")}
                  className={`text-xs h-7 px-2.5 ${externalType === "url" ? "bg-sky-600 text-white" : "border-slate-700 text-slate-300"}`}
                >
                  <ExternalLink className="w-3 h-3 mr-1" />
                  URL
                </Button>
                <Button
                  type="button"
                  variant={externalType === "email" ? "default" : "outline"}
                  size="sm"
                  onClick={() => setExternalType("email")}
                  className={`text-xs h-7 px-2.5 ${externalType === "email" ? "bg-sky-600 text-white" : "border-slate-700 text-slate-300"}`}
                >
                  <Mail className="w-3 h-3 mr-1" />
                  {isSv ? "E-post" : "Email"}
                </Button>
                <Button
                  type="button"
                  variant={externalType === "phone" ? "default" : "outline"}
                  size="sm"
                  onClick={() => setExternalType("phone")}
                  className={`text-xs h-7 px-2.5 ${externalType === "phone" ? "bg-sky-600 text-white" : "border-slate-700 text-slate-300"}`}
                >
                  <Phone className="w-3 h-3 mr-1" />
                  {isSv ? "Telefon" : "Phone"}
                </Button>
              </div>

              {externalType === "url" && (
                <div className="space-y-3">
                  <div>
                    <Label className="text-xs font-medium text-slate-300 mb-1 block">
                      {isSv ? "Webbadress" : "Web URL"}
                    </Label>
                    <Input
                      type="text"
                      placeholder="https://example.com"
                      value={urlValue}
                      onChange={(e) => setUrlValue(e.target.value)}
                      className="h-8 text-xs bg-slate-950/80 border-slate-700 text-slate-200 placeholder:text-slate-500 focus-visible:ring-sky-500"
                    />
                  </div>
                  <label className="flex items-center gap-2 cursor-pointer text-xs text-slate-300">
                    <input
                      type="checkbox"
                      checked={openInNewTab}
                      onChange={(e) => setOpenInNewTab(e.target.checked)}
                      className="rounded bg-slate-900 border-slate-700 text-sky-600 focus:ring-sky-500 w-3.5 h-3.5"
                    />
                    <span>
                      {isSv ? "Öppna i ny flik (rekommenderas för externa länkar)" : "Open in new tab (recommended for external links)"}
                    </span>
                  </label>
                </div>
              )}

              {externalType === "email" && (
                <div>
                  <Label className="text-xs font-medium text-slate-300 mb-1 block">
                    {isSv ? "E-postadress" : "Email address"}
                  </Label>
                  <Input
                    type="email"
                    placeholder="namn@foretag.se"
                    value={emailValue}
                    onChange={(e) => setEmailValue(e.target.value)}
                    className="h-8 text-xs bg-slate-950/80 border-slate-700 text-slate-200 placeholder:text-slate-500 focus-visible:ring-sky-500"
                  />
                </div>
              )}

              {externalType === "phone" && (
                <div>
                  <Label className="text-xs font-medium text-slate-300 mb-1 block">
                    {isSv ? "Telefonnummer" : "Phone number"}
                  </Label>
                  <Input
                    type="tel"
                    placeholder="+46 70 123 45 67"
                    value={phoneValue}
                    onChange={(e) => setPhoneValue(e.target.value)}
                    className="h-8 text-xs bg-slate-950/80 border-slate-700 text-slate-200 placeholder:text-slate-500 focus-visible:ring-sky-500"
                  />
                </div>
              )}
            </TabsContent>
          </Tabs>

          {/* Common Link Text Input */}
          <div className="pt-2 border-t border-slate-800">
            <Label className="text-xs font-medium text-slate-300 mb-1 block">
              {isSv ? "Länktext" : "Link text"}
            </Label>
            <Input
              type="text"
              placeholder={isSv ? "Text som visas i dokumentet..." : "Text displayed in the document..."}
              value={linkText}
              onChange={(e) => {
                setLinkText(e.target.value);
                setHasManuallyEditedText(true);
              }}
              className="h-8 text-xs bg-slate-950/80 border-slate-700 text-slate-200 placeholder:text-slate-500 focus-visible:ring-sky-500"
            />
          </div>

          {/* Error Message */}
          {error && (
            <div className="text-xs text-rose-400 bg-rose-950/30 border border-rose-900/50 p-2 rounded">
              {error}
            </div>
          )}

          {/* Footer Controls */}
          <DialogFooter className="flex items-center justify-between sm:justify-between pt-2">
            <div>
              {isEditingExisting && onRemove && (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={onRemove}
                  className="text-xs h-8 text-rose-400 hover:text-rose-300 hover:bg-rose-950/30"
                >
                  <Trash2 className="w-3.5 h-3.5 mr-1" />
                  {isSv ? "Ta bort länk" : "Remove link"}
                </Button>
              )}
            </div>

            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => onOpenChange(false)}
                className="text-xs h-8 border-slate-700 text-slate-300 hover:bg-slate-800"
              >
                {isSv ? "Avbryt" : "Cancel"}
              </Button>
              <Button
                type="submit"
                size="sm"
                className="text-xs h-8 bg-sky-600 hover:bg-sky-500 text-white font-medium"
              >
                {isEditingExisting
                  ? isSv
                    ? "Spara länk"
                    : "Save link"
                  : isSv
                  ? "Infoga länk"
                  : "Insert link"}
              </Button>
            </div>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
