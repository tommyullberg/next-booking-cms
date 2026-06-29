"use client";

import React, { useState, useMemo, useId } from "react";
import { useLocale, useTranslations } from "next-intl";
import { Plus, Edit3, Trash2, Search, Lock, ArrowUpDown, ArrowUp, ArrowDown } from "lucide-react";
import { HOMEPAGE_ID, cleanSlugInput, validateSlugInput } from "@cms/utils/slug";
import { CMSTemplateOption, DEFAULT_CMS_TEMPLATES, formatTemplateLabel } from "@cms/templates/types";
import {
  AdminLanguage,
  LANGUAGE_META,
  getLanguageMeta,
} from "@cms/constants/languages";
import {
  AiFieldSuggestionsPopover,
  AiFieldTranslateButton,
  AiTranslateMissingButton,
  useAiTranslationAvailability,
  useStructuredFieldTranslator,
} from "../components/ai-field-translator";
import {
  Badge,
  Button,
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  FlagIcon,
  FormField,
  Input,
  Label,
  NativeSelect,
} from "@cms/components/ui";
import { useConfirm } from "@cms/components/confirm";

export interface PageListItem {
  id: number | string;
  page_title: string;
  slug: string;
  slug_mode?: string;
  template_name: string;
  status: "NEW" | "PUBLISHED" | "ARCHIVED";
  created_date: string | Date;
  active_languages?: string[] | null | unknown;
  section?: { id: string; name: string } | null;
  translations?: Array<{ locale: string; page_title?: string }>;
  _count?: { page_fields: number };
}

/**
 * Resolves the active language codes to display in the Pages list table.
 * Prefers page.active_languages so newly enabled or disabled languages reflect
 * accurately even before translation rows are created or removed.
 */
export function resolvePageListActiveLanguages(
  page: Pick<PageListItem, "active_languages" | "translations">,
  defaultLanguage: string,
  siteActiveLanguages?: string[]
): string[] {
  const normalizedDefault = (defaultLanguage || "sv").trim().toLowerCase();
  const normalizedSiteLangs =
    Array.isArray(siteActiveLanguages) && siteActiveLanguages.length > 0
      ? Array.from(
          new Set(
            siteActiveLanguages
              .map((l) => l.trim().toLowerCase())
              .filter(Boolean)
          )
        )
      : null;

  if (Array.isArray(page.active_languages)) {
    const normalizedPageLangs = Array.from(
      new Set(
        page.active_languages
          .filter((l): l is string => typeof l === "string")
          .map((l) => l.trim().toLowerCase())
          .filter(Boolean)
      )
    );
    if (normalizedPageLangs.length > 0) {
      if (normalizedSiteLangs) {
        const filtered = normalizedPageLangs.filter((l) =>
          normalizedSiteLangs.includes(l)
        );
        return filtered.length > 0 ? filtered : normalizedPageLangs;
      }
      return normalizedPageLangs;
    }
  }

  const fallbackLocales = [
    normalizedDefault,
    ...(page.translations?.map((t) => t.locale.trim().toLowerCase()) || []),
  ].filter(Boolean);

  return Array.from(new Set(fallbackLocales));
}

export type PageSortField = "id" | "title" | "slug" | "section" | "template" | "status";
export type SortDirection = "asc" | "desc";

export interface PagesViewProps {
  pages: PageListItem[];
  sections: Array<{ id: string; name: string; start_page_id?: number | string | null }>;
  availableTemplates?: CMSTemplateOption[];
  activeLanguages?: string[];
  activeLocales?: string[];
  defaultLanguage?: string;
  adminLanguage?: AdminLanguage;
  aiTranslationEnabled?: boolean;
  onEditPage: (pageId: number | string) => void;
  onCreatePage: (data: {
    pageTitle: string;
    slug: string;
    templateName: string;
    sectionId?: string | null;
    translations?: Array<{ locale: string; pageTitle: string }>;
  }) => Promise<void>;
  onDeletePage: (pageId: number | string) => Promise<void>;
}

export function PagesView({
  pages,
  sections,
  availableTemplates = DEFAULT_CMS_TEMPLATES,
  activeLanguages,
  activeLocales,
  defaultLanguage = "sv",
  adminLanguage,
  aiTranslationEnabled: propAiTranslationEnabled,
  onEditPage,
  onCreatePage,
  onDeletePage,
}: PagesViewProps) {
  const t = useTranslations("pages");
  const tCommon = useTranslations("common");
  const intlLocale = useLocale();
  const effectiveAdminLanguage: AdminLanguage =
    adminLanguage ?? (intlLocale === "sv" ? "sv" : "en");
  const { confirm } = useConfirm();
  const aiEnabled = useAiTranslationAvailability(propAiTranslationEnabled);
  const translator = useStructuredFieldTranslator(effectiveAdminLanguage);

  const [search, setSearch] = useState("");
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [newTitleSv, setNewTitleSv] = useState("");
  const [newTranslations, setNewTranslations] = useState<Record<string, string>>({});
  const [newSlug, setNewSlug] = useState("");
  const [newTemplate, setNewTemplate] = useState("article");
  const [newSectionId, setNewSectionId] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  const createTitleId = useId();

  const [sortField, setSortField] = useState<PageSortField>("id");
  const [sortDirection, setSortDirection] = useState<SortDirection>("asc");

  const effectiveLocales = activeLocales || activeLanguages || ["sv", "en"];
  const secondaryLocales = effectiveLocales.filter((l) => l !== defaultLanguage);

  const nextIdPreview = pages.reduce((max, p) => Math.max(max, Number(p.id) || 1001), 1001) + 1;

  const newSlugValidation = validateSlugInput(newSlug, {
    existingPages: pages,
  });

  const handleToggleSort = (field: PageSortField) => {
    if (sortField === field) {
      setSortDirection((prev) => (prev === "asc" ? "desc" : "asc"));
    } else {
      setSortField(field);
      setSortDirection("asc");
    }
  };

  const renderSortIcon = (field: PageSortField) => {
    if (sortField !== field) {
      return <ArrowUpDown className='cms-icon-xs text-slate-500 opacity-60' />;
    }
    return sortDirection === "asc" ? (
      <ArrowUp className='cms-icon-xs text-sky-400 font-bold' />
    ) : (
      <ArrowDown className='cms-icon-xs text-sky-400 font-bold' />
    );
  };

  const formatSlugDisplay = (page: PageListItem) => {
    if (Number(page.id) === HOMEPAGE_ID || !page.slug || page.slug === "/") {
      return "/";
    }
    return page.slug.startsWith("/") ? page.slug : `/${page.slug}`;
  };

  const sortedAndFilteredPages = useMemo(() => {
    const list = pages.filter(
      (p) =>
        p.page_title.toLowerCase().includes(search.toLowerCase()) ||
        p.slug.toLowerCase().includes(search.toLowerCase()) ||
        String(p.id).includes(search.trim()),
    );

    return [...list].sort((a, b) => {
      let cmp = 0;
      switch (sortField) {
        case "id": {
          const numA = Number(a.id);
          const numB = Number(b.id);
          if (!isNaN(numA) && !isNaN(numB)) {
            cmp = numA - numB;
          } else {
            cmp = String(a.id).localeCompare(String(b.id));
          }
          break;
        }
        case "title": {
          cmp = a.page_title.localeCompare(b.page_title, "sv", { sensitivity: "base" });
          break;
        }
        case "slug": {
          cmp = formatSlugDisplay(a).localeCompare(formatSlugDisplay(b), "sv", { sensitivity: "base" });
          break;
        }
        case "section": {
          const secA = a.section?.name || "";
          const secB = b.section?.name || "";
          cmp = secA.localeCompare(secB, "sv", { sensitivity: "base" });
          break;
        }
        case "template": {
          const labelA =
            Number(a.id) === HOMEPAGE_ID ? "Startpage" : formatTemplateLabel(a.template_name, availableTemplates);
          const labelB =
            Number(b.id) === HOMEPAGE_ID ? "Startpage" : formatTemplateLabel(b.template_name, availableTemplates);
          cmp = labelA.localeCompare(labelB, "sv", { sensitivity: "base" });
          break;
        }
        case "status": {
          cmp = a.status.localeCompare(b.status);
          break;
        }
        default:
          cmp = 0;
      }

      if (cmp === 0) {
        const numA = Number(a.id);
        const numB = Number(b.id);
        if (!isNaN(numA) && !isNaN(numB)) {
          return numA - numB;
        }
        return String(a.id).localeCompare(String(b.id));
      }

      return sortDirection === "asc" ? cmp : -cmp;
    });
  }, [pages, search, sortField, sortDirection, availableTemplates]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitleSv.trim()) return;
    const cleanedSlug = cleanSlugInput(newSlug, false);
    const check = validateSlugInput(cleanedSlug, { existingPages: pages });
    if (!check.isValid) return;

    setIsSubmitting(true);
    try {
      const translationPayload = secondaryLocales.map((loc) => ({
        locale: loc,
        pageTitle: (newTranslations[loc] || "").trim() || newTitleSv.trim(),
      }));

      await onCreatePage({
        pageTitle: newTitleSv.trim(),
        slug: cleanedSlug,
        templateName: newTemplate,
        sectionId: newSectionId || null,
        translations: translationPayload,
      });
      translator.dismissPopover();
      translator.clearFeedback("create-page-title");
      setIsModalOpen(false);
      setNewTitleSv("");
      setNewTranslations({});
      setNewSlug("");
      setNewSectionId("");
      setNewTemplate("article");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className='space-y-6'>
      <div className='flex flex-col sm:flex-row sm:items-center justify-between gap-4'>
        <div>
          <h1 className='text-2xl font-bold tracking-tight text-white'>{t("title")}</h1>
          <p className='mt-1 cms-text-meta'>{t("subtitle")}</p>
        </div>

        <Button
          type='button'
          variant='adminPrimary'
          size='sm'
          onClick={() => setIsModalOpen(true)}>
          <Plus className='cms-icon-md' />
          <span>{t("createPage")}</span>
        </Button>
      </div>

      <div className='flex items-center gap-3'>
        <div className='relative flex-1 max-w-md'>
          <Search className='cms-icon-md absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-500 pointer-events-none' />
          <Input
            type='text'
            variant='admin'
            size='sm'
            placeholder={t("searchPlaceholder")}
            aria-label={t("searchPlaceholder")}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className='pl-10'
          />
        </div>
      </div>

      {/* Pages Table */}
      <div className='overflow-hidden rounded-2xl border border-slate-800/90 bg-slate-900/40'>
        <table className='w-full text-left text-xs'>
          <thead className='cms-table-header'>
            <tr>
              <th
                onClick={() => handleToggleSort("id")}
                className={`py-3 px-4 w-20 cursor-pointer transition select-none ${
                  sortField === "id" ? "text-white font-semibold" : "hover:text-white"
                }`}>
                <div className='flex items-center gap-1.5'>
                  <span>ID</span>
                  {renderSortIcon("id")}
                </div>
              </th>
              <th className='py-3 px-4 select-none'>
                <div className='flex items-center gap-1.5'>
                  <button
                    type='button'
                    onClick={() => handleToggleSort("title")}
                    className={`flex items-center gap-1 transition cursor-pointer text-left ${
                      sortField === "title" ? "text-white font-semibold" : "text-slate-400 hover:text-white"
                    }`}
                    title='Sort by Title'
                    aria-label='Sort by Title'>
                    <span>{t("table.title")}</span>
                    {renderSortIcon("title")}
                  </button>
                  <span className='text-slate-600 font-normal'>/</span>
                  <button
                    type='button'
                    onClick={() => handleToggleSort("slug")}
                    className={`flex items-center gap-1 transition cursor-pointer text-left ${
                      sortField === "slug" ? "text-white font-semibold" : "text-slate-400 hover:text-white"
                    }`}
                    title='Sort by URL / Slug'
                    aria-label='Sort by URL / Slug'>
                    <span>{t("table.slug")}</span>
                    {renderSortIcon("slug")}
                  </button>
                </div>
              </th>
              <th
                onClick={() => handleToggleSort("section")}
                className={`py-3 px-4 cursor-pointer transition select-none ${
                  sortField === "section" ? "text-white font-semibold" : "hover:text-white"
                }`}>
                <div className='flex items-center gap-1.5'>
                  <span>{t("table.section")}</span>
                  {renderSortIcon("section")}
                </div>
              </th>
              <th
                onClick={() => handleToggleSort("template")}
                className={`py-3 px-4 cursor-pointer transition select-none ${
                  sortField === "template" ? "text-white font-semibold" : "hover:text-white"
                }`}>
                <div className='flex items-center gap-1.5'>
                  <span>{t("table.template")}</span>
                  {renderSortIcon("template")}
                </div>
              </th>
              <th
                onClick={() => handleToggleSort("status")}
                className={`py-3 px-4 cursor-pointer transition select-none ${
                  sortField === "status" ? "text-white font-semibold" : "hover:text-white"
                }`}>
                <div className='flex items-center gap-1.5'>
                  <span>{t("table.status")}</span>
                  {renderSortIcon("status")}
                </div>
              </th>
              <th className='py-3 px-4'>{t("table.languages")}</th>
              <th className='py-3 px-4 text-right'>{t("table.actions")}</th>
            </tr>
          </thead>
          <tbody className='divide-y divide-slate-800/60'>
            {sortedAndFilteredPages.length === 0 ? (
              <tr>
                <td colSpan={7} className='py-8 text-center text-slate-500'>
                  {tCommon("noResults")}
                </td>
              </tr>
            ) : (
              sortedAndFilteredPages.map((page) => {
                const isHomepage = Number(page.id) === HOMEPAGE_ID;
                return (
                  <tr
                    key={page.id}
                    onClick={() => onEditPage(page.id)}
                    className='hover:bg-slate-900/70 transition cursor-pointer'>
                    <td className='py-3 px-4 cms-text-code'>{page.id}</td>
                    <td className='py-3 px-4'>
                      <div className='flex items-center gap-2'>
                        <span className='font-semibold text-white'>{page.page_title}</span>
                        {isHomepage && (
                          <Badge variant='adminAccent' size='xs'>
                            <Lock className='cms-icon-xs' />
                            <span>Startpage</span>
                          </Badge>
                        )}
                      </div>
                      <div className='cms-text-code text-slate-500'>{formatSlugDisplay(page)}</div>
                    </td>
                    <td className='py-3 px-4 text-slate-300'>
                      {page.section?.name || <span className='text-slate-600'>—</span>}
                    </td>
                    <td className='py-3 px-4 text-slate-400'>
                      {isHomepage ? "Startpage" : formatTemplateLabel(page.template_name, availableTemplates)}
                    </td>
                    <td className='py-3 px-4'>
                      <Badge
                        variant={
                          page.status === "PUBLISHED"
                            ? "adminSuccess"
                            : page.status === "NEW"
                              ? "adminWarning"
                              : "adminDanger"
                        }
                        size='xs'
                        className='uppercase'>
                        {page.status}
                      </Badge>
                    </td>
                    <td className='py-3 px-4'>
                      <div className='flex items-center gap-1'>
                        {resolvePageListActiveLanguages(
                          page,
                          defaultLanguage,
                          effectiveLocales
                        ).map((loc) => {
                          const meta = LANGUAGE_META[loc] || getLanguageMeta(loc);
                          const isDefault =
                            loc === defaultLanguage.toLowerCase();
                          return (
                            <span
                              key={loc}
                              className={
                                isDefault
                                  ? "rounded bg-slate-800 px-1.5 py-0.5 cms-text-caption font-mono text-slate-300 uppercase"
                                  : "rounded bg-sky-500/10 border border-sky-500/20 px-1.5 py-0.5 cms-text-caption font-mono text-sky-400 uppercase"
                              }>
                              {meta.code}
                            </span>
                          );
                        })}
                      </div>
                    </td>
                    <td className='py-3 px-4 text-right' onClick={(e) => e.stopPropagation()}>
                      <div className='flex items-center justify-end gap-1'>
                        <Button
                          type='button'
                          variant='adminSecondary'
                          size='sm'
                          onClick={() => onEditPage(page.id)}
                          title={tCommon("edit")}
                          aria-label={`${tCommon("edit")} ${page.page_title}`}>
                          <Edit3 className='cms-icon-sm' />
                          <span>{tCommon("edit")}</span>
                        </Button>
                        {!isHomepage && (
                          <Button
                            type='button'
                            variant='adminGhost'
                            size='iconSm'
                            onClick={async () => {
                              await confirm({
                                title: tCommon("delete"),
                                description: t("modal.deleteConfirm", { title: page.page_title }),
                                variant: "destructive",
                                onConfirm: async () => {
                                  await onDeletePage(page.id);
                                },
                              });
                            }}
                            className='text-slate-400 hover:text-red-400 hover:bg-slate-800/80'
                            title={tCommon("delete")}
                            aria-label={`${tCommon("delete")} ${page.page_title}`}>
                            <Trash2 className='cms-icon-md' />
                          </Button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {/* Create Page Dialog */}
      <Dialog
        open={isModalOpen}
        onOpenChange={(open) => {
          setIsModalOpen(open);
          if (!open) {
            translator.dismissPopover();
            translator.clearFeedback("create-page-title");
          }
        }}>
        <DialogContent variant='admin' size='sm'>
          <DialogHeader>
            <DialogTitle>{t("modal.createTitle")}</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleCreate} className='space-y-4'>
            <div className='space-y-2'>
              <div className='flex items-center justify-between gap-2'>
                <Label htmlFor={createTitleId} className='block text-xs font-medium text-slate-300'>
                  {t("modal.titleLabel")}
                </Label>
                {secondaryLocales.length > 0 && (
                  <AiTranslateMissingButton
                    aiEnabled={aiEnabled}
                    sourceEmpty={!newTitleSv.trim()}
                    hasMissingTargets={secondaryLocales.some(
                      (loc) => !(newTranslations[loc] || "").trim()
                    )}
                    sourceLang={defaultLanguage}
                    adminLanguage={effectiveAdminLanguage}
                    isLoading={translator.batchLoadingGroup === "create-page-title"}
                    onClick={() =>
                      translator.translateMissing({
                        groupKey: "create-page-title",
                        sourceText: newTitleSv,
                        sourceLang: defaultLanguage,
                        targetLocales: secondaryLocales,
                        fieldContext: "page-title",
                        isEmpty: (loc) => !(newTranslations[loc] || "").trim(),
                        onApply: (loc, value) =>
                          setNewTranslations((prev) => ({
                            ...prev,
                            [loc]: value,
                          })),
                      })
                    }
                  />
                )}
              </div>
              <div className='space-y-2'>
                {/* Primary Language */}
                <div className='flex items-center rounded-xl border border-admin-border bg-admin-field overflow-hidden focus-within:border-admin-accent transition'>
                  <span className='flex items-center gap-2 px-3 py-2 text-xs font-medium text-slate-400 bg-admin-surface-subtle border-r border-admin-border shrink-0 w-20'>
                    <FlagIcon code={defaultLanguage} size='sm' />
                    <span className='cms-text-code'>
                      {LANGUAGE_META[defaultLanguage]?.code ||
                        defaultLanguage.toUpperCase()}
                    </span>
                  </span>
                  <input
                    id={createTitleId}
                    type='text'
                    required
                    placeholder='Sidrubrik...'
                    value={newTitleSv}
                    onChange={(e) => setNewTitleSv(e.target.value)}
                    className='w-full bg-transparent px-3 py-2 text-xs text-white placeholder-slate-500 focus:outline-none'
                  />
                </div>

                {/* Secondary Active Languages */}
                {secondaryLocales.map((loc) => {
                  const meta = LANGUAGE_META[loc] || {
                    code: loc.toUpperCase(),
                    flag: "",
                    label: loc,
                  };
                  const subTitleId = `${createTitleId}-${loc}`;
                  const aiKey = `create-page:title:${loc}`;
                  const currentVal = newTranslations[loc] || "";
                  return (
                    <div key={loc} className='space-y-1'>
                      <div className='flex items-center rounded-xl border border-admin-border/80 bg-admin-field/80 overflow-hidden focus-within:border-admin-accent transition'>
                        <span className='flex items-center gap-2 px-3 py-2 text-xs font-medium text-slate-400 bg-admin-surface-subtle border-r border-admin-border/80 shrink-0 w-20'>
                          <FlagIcon code={loc} size='sm' />
                          <span className='cms-text-code'>{meta.code}</span>
                        </span>
                        <input
                          id={subTitleId}
                          type='text'
                          aria-label={`Page title in ${meta.label}`}
                          value={currentVal}
                          onChange={(e) =>
                            setNewTranslations((prev) => ({
                              ...prev,
                              [loc]: e.target.value,
                            }))
                          }
                          placeholder={`Page title in ${meta.label}...`}
                          className='flex-1 min-w-0 bg-transparent px-3 py-2 text-xs text-white placeholder-slate-500 focus:outline-none'
                        />
                        <AiFieldTranslateButton
                          aiEnabled={aiEnabled}
                          sourceEmpty={!newTitleSv.trim()}
                          sourceLang={defaultLanguage}
                          targetLang={loc}
                          adminLanguage={effectiveAdminLanguage}
                          fieldLabel={meta.label}
                          isLoading={translator.loadingKey === aiKey}
                          isActive={translator.popover?.key === aiKey}
                          onClick={() => {
                            if (translator.popover?.key === aiKey) {
                              translator.dismissPopover();
                              return;
                            }
                            translator.translateSingle({
                              key: aiKey,
                              text: newTitleSv,
                              sourceLang: defaultLanguage,
                              targetLang: loc,
                              fieldContext: "page-title",
                            });
                          }}
                        />
                      </div>
                      <AiFieldSuggestionsPopover
                        popover={translator.popover}
                        errorState={translator.errorState}
                        fieldKey={aiKey}
                        adminLanguage={effectiveAdminLanguage}
                        multiline={false}
                        hasExistingValue={currentVal.trim().length > 0}
                        onApply={(val) => {
                          setNewTranslations((prev) => ({
                            ...prev,
                            [loc]: val,
                          }));
                          translator.dismissPopover();
                        }}
                        onDismiss={translator.dismissPopover}
                        onRetry={(payload) => translator.translateSingle(payload)}
                      />
                    </div>
                  );
                })}
                {translator.batchFeedback["create-page-title"] && (
                  <p
                    className={`text-[11px] ${
                      translator.batchFeedback["create-page-title"].type === "error"
                        ? "text-rose-400"
                        : "text-emerald-400"
                    }`}
                  >
                    {translator.batchFeedback["create-page-title"].message}
                  </p>
                )}
              </div>
            </div>

            <FormField
              label={t("modal.slugLabel")}
              labelVariant='admin'
              error={!newSlugValidation.isValid ? newSlugValidation.error : undefined}>
              {(control) => (
                <div
                  className={`flex items-center rounded-xl border bg-admin-field overflow-hidden transition ${
                    !newSlugValidation.isValid
                      ? "border-red-500 ring-1 ring-red-500/30"
                      : "border-admin-border focus-within:border-admin-accent"
                  }`}>
                  <span className='px-3 py-2.5 cms-text-code text-slate-500 bg-admin-surface-subtle border-r border-admin-border'>
                    /
                  </span>
                  <input
                    {...control}
                    type='text'
                    placeholder={`${nextIdPreview}`}
                    value={newSlug}
                    onChange={(e) => setNewSlug(cleanSlugInput(e.target.value, true))}
                    onBlur={() => setNewSlug((prev) => cleanSlugInput(prev, false))}
                    className='w-full bg-transparent p-2.5 cms-text-code text-white placeholder-slate-500 focus:outline-none'
                  />
                </div>
              )}
            </FormField>

            <FormField
              label={t("modal.sectionLabel")}
              labelVariant='admin'>
              <NativeSelect
                variant='admin'
                size='sm'
                value={newSectionId}
                onChange={(e) => setNewSectionId(e.target.value)}>
                <option value=''>{t("modal.noSectionOption")}</option>
                {sections
                  .filter((s) => Number(s.start_page_id) !== HOMEPAGE_ID)
                  .map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
              </NativeSelect>
            </FormField>

            <FormField
              label={t("modal.templateLabel")}
              labelVariant='admin'>
              <NativeSelect
                variant='admin'
                size='sm'
                value={newTemplate}
                onChange={(e) => setNewTemplate(e.target.value)}>
                {availableTemplates
                  .filter((t) => !t.isProtected)
                  .map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.label}
                    </option>
                  ))}
              </NativeSelect>
            </FormField>

            <div className='flex items-center justify-end gap-2 pt-2'>
              <Button
                type='button'
                variant='adminSecondary'
                size='sm'
                onClick={() => setIsModalOpen(false)}>
                {tCommon("cancel")}
              </Button>
              <Button
                type='submit'
                variant='adminPrimary'
                size='sm'
                disabled={isSubmitting || !newSlugValidation.isValid}>
                {isSubmitting ? tCommon("loading") : t("createPage")}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
