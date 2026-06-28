"use client";

import React, { useState, useId } from "react";
import { useLocale, useTranslations } from "next-intl";
import { Card } from "@cms/components/ui";
import { cleanSlugInput, validateSlugInput } from "@cms/utils/slug";
import {
  DEFAULT_CMS_TEMPLATES,
  resolveTemplateOption,
} from "@cms/templates/types";
import {
  AdminLanguage,
  DEFAULT_SITE_LANGUAGE,
  DEFAULT_LANGUAGE_URL_PREFIX,
  SupportedLocale,
} from "@cms/constants/languages";
import { DefaultLanguageUrlPrefix } from "@cms/types/settings";
import { formatDateInput } from "@cms/constants/dates";
import {
  PageEditorData,
  PageEditorViewProps,
  PageStatus,
} from "./page-editor/types";
import {
  usePageEditorLanguages,
  usePageEditorSlugs,
  usePageEditorTranslations,
  usePageEditorFieldLayouts,
} from "./page-editor/hooks";
import {
  PageEditorHeader,
  ActiveLanguagesSection,
  PageMetadataSection,
  SlugEditor,
  SeoSection,
  TemplateSelector,
  SectionSelector,
  CategoriesSection,
  PublicationSection,
  PageStatusSidebar,
} from "./page-editor/components";
import {
  AiTranslateMissingButton,
  buildPageTitlesContextHint,
  type TranslateMissingBatchEntry,
  useAiTranslationAvailability,
  useStructuredFieldTranslator,
} from "../components/ai-field-translator";

export type { PageStatus, PageEditorData, PageEditorViewProps };

export function PageEditorView({
  page,
  availableTemplates = DEFAULT_CMS_TEMPLATES,
  existingPages = [],
  sections = [],
  categoryTypes = [],
  bookingObjects = [],
  activeLanguages,
  activeLocales = ["sv", "en", "de"],
  defaultLanguage: propDefaultLanguage = DEFAULT_SITE_LANGUAGE,
  defaultLanguageUrlPrefix: propDefaultLanguageUrlPrefix = DEFAULT_LANGUAGE_URL_PREFIX,
  adminLanguage,
  titleSuffix,
  aiTranslationEnabled: propAiTranslationEnabled,
  initialFieldLayouts,
  onBack,
  onSave,
}: PageEditorViewProps) {
  const t = useTranslations("pageEditor");
  const intlLocale = useLocale();
  const effectiveAdminLanguage: AdminLanguage =
    adminLanguage ?? (intlLocale === "sv" ? "sv" : "en");
  const aiEnabled = useAiTranslationAvailability(propAiTranslationEnabled);
  const translator = useStructuredFieldTranslator(effectiveAdminLanguage);

  const defaultLanguage: SupportedLocale = propDefaultLanguage;
  const defaultLanguageUrlPrefix: DefaultLanguageUrlPrefix = propDefaultLanguageUrlPrefix;
  const isHomepage = Number(page.id) === 1001;

  // Language management
  const {
    siteLanguages,
    pageActiveLanguages,
    togglePageLanguage,
    secondaryActiveLocales,
  } = usePageEditorLanguages({
    page,
    activeLanguages,
    activeLocales,
    defaultLanguage,
  });

  // Slug management
  const {
    slugMode,
    slug,
    setSlug,
    separateSlugs,
    setSeparateSlugs,
    handleSlugModeChange,
    slugValidation,
    slugErrors,
    setSlugErrors,
  } = usePageEditorSlugs({
    page,
    isHomepage,
    defaultLanguage,
    siteLanguages,
    existingPages,
  });

  // Translations & metadata management
  const {
    primaryTitle,
    setPrimaryTitle,
    primaryLinkTitle,
    setPrimaryLinkTitle,
    primaryMetaTitle,
    setPrimaryMetaTitle,
    primaryMetaDesc,
    setPrimaryMetaDesc,
    translations,
    useSamePageTitle,
    setUseSamePageTitle,
    useSameLinkTitle,
    setUseSameLinkTitle,
    titleErrors,
    setTitleErrors,
    updateTranslation,
  } = usePageEditorTranslations({
    page,
    defaultLanguage,
    siteLanguages,
  });

  // Multilingual field layout preferences (persisted per administrator)
  const { fieldLayouts, setLayout } = usePageEditorFieldLayouts({
    initialLayouts: initialFieldLayouts,
  });

  // Form field unique IDs for accessibility
  const primaryInputId = useId();
  const primaryLinkId = useId();
  const pubStartId = useId();
  const pubEndId = useId();
  const primaryMetaTitleId = useId();
  const primaryMetaDescId = useId();
  const templateLabelId = useId();
  const templateTriggerId = useId();
  const templateListboxId = useId();
  const sectionLabelId = useId();
  const sectionTriggerId = useId();
  const sectionListboxId = useId();

  // Template and category state
  const initialResolved = resolveTemplateOption(page.template_name, availableTemplates);
  const [templateName, setTemplateName] = useState<string>(
    isHomepage ? "startpage" : initialResolved.id
  );
  const [sectionId, setSectionId] = useState<string>(page.section_id || "");
  const [selectedCategoryIds, setSelectedCategoryIds] = useState<string[]>(() =>
    Array.isArray(page.categories) ? page.categories.map((c) => c.id) : []
  );

  const selectableTemplates = React.useMemo(
    () => availableTemplates.filter((opt) => !opt.isProtected),
    [availableTemplates]
  );
  const currentTemplateOption = resolveTemplateOption(templateName, availableTemplates);

  // Status and publication state
  const [savedStatus, setSavedStatus] = useState<PageStatus>(page.status || "NEW");
  const [status, setStatus] = useState<PageStatus>(page.status || "NEW");
  const [publicationStart, setPublicationStart] = useState<string>(
    formatDateInput(page.publication_start)
  );
  const [publicationEnd, setPublicationEnd] = useState<string>(
    formatDateInput(page.publication_end)
  );

  const [isSaving, setIsSaving] = useState(false);
  const [saveSuccess, setSaveSuccess] = useState(false);
  const [lastSavedText, setLastSavedText] = useState(() =>
    t("minutesAgoBy", { author: "Super Admin (SU)" })
  );

  // Linked booking object
  const linkedBookingObject = React.useMemo(() => {
    if (!bookingObjects || !page.id) return null;
    return (
      bookingObjects.find((o) => Number(o.page_id) === Number(page.id)) || null
    );
  }, [bookingObjects, page.id]);

  // Status labels & options
  const statusOptions: PageStatus[] = ["NEW", "PUBLISHED", "ARCHIVED"];
  const getStatusLabel = (st: PageStatus) => {
    if (st === "PUBLISHED") return t("published");
    if (st === "NEW") return t("new");
    return t("archived");
  };

  const getTemplateLabel = (optId: string, fallbackLabel: string) => {
    switch (optId.toLowerCase()) {
      case "startpage":
        return t("templateStartpage");
      case "booking-unit":
      case "booking":
        return t("templateBookingUnit");
      case "booking-overview":
        return t("templateBookingOverview");
      case "article":
        return t("templateArticle");
      case "contact":
        return t("templateContact");
      default:
        return fallbackLabel;
    }
  };

  // Central save handler
  const handleSave = async (e?: React.FormEvent) => {
    e?.preventDefault();

    // 1. Validate primary title and active locale titles
    const newTitleErrors: Record<string, string> = {};
    if (pageActiveLanguages.includes(defaultLanguage)) {
      if (!primaryTitle || !primaryTitle.trim()) {
        newTitleErrors[defaultLanguage] =
          adminLanguage === "sv"
            ? "Sidtitel är obligatorisk."
            : "Page title is required.";
      }
    }
    for (const loc of secondaryActiveLocales) {
      const locTitle = translations[loc]?.pageTitle;
      if (!locTitle || !locTitle.trim()) {
        newTitleErrors[loc] =
          adminLanguage === "sv"
            ? "Sidtitel är obligatorisk."
            : "Page title is required.";
      }
    }

    if (Object.keys(newTitleErrors).length > 0) {
      setTitleErrors(newTitleErrors);
      return;
    }
    setTitleErrors({});

    // 2. Validate slugs
    const newSlugErrors: Record<string, string> = {};
    if (!isHomepage) {
      if (slugMode === "same") {
        const finalCleanSlug = cleanSlugInput(slug, false);
        const check = validateSlugInput(finalCleanSlug, {
          currentPageId: page.id,
          existingPages,
        });
        if (!check.isValid) {
          newSlugErrors["common"] = check.error || "Invalid URL slug.";
        }
      } else {
        for (const loc of pageActiveLanguages) {
          const locSlug = cleanSlugInput(separateSlugs[loc] || "", false);
          if (locSlug) {
            const check = validateSlugInput(locSlug, {
              currentPageId: page.id,
              existingPages,
            });
            if (!check.isValid) {
              newSlugErrors[loc] = check.error || "Invalid URL slug.";
            }
          }
        }
      }
    }

    if (Object.keys(newSlugErrors).length > 0) {
      setSlugErrors(newSlugErrors);
      return;
    }
    setSlugErrors({});

    setIsSaving(true);
    setSaveSuccess(false);

    try {
      const translationPayload = siteLanguages
        .filter((loc) => loc !== defaultLanguage)
        .map((loc) => {
          const current = translations[loc] || {
            pageTitle: "",
            linkDescription: "",
            metaTitle: "",
            metaDescription: "",
          };
          const effPageTitle = useSamePageTitle ? primaryTitle : current.pageTitle || primaryTitle;
          const rawLink = useSameLinkTitle ? primaryLinkTitle : current.linkDescription;
          const effLink = rawLink && rawLink.trim() ? rawLink.trim() : null;
          const locSlug =
            slugMode === "separate"
              ? (separateSlugs[loc] ? cleanSlugInput(separateSlugs[loc], false) : null)
              : null;

          return {
            locale: loc,
            pageTitle: effPageTitle,
            linkDescription: effLink,
            metaTitle: current.metaTitle ? current.metaTitle : null,
            metaDescription: current.metaDescription ? current.metaDescription : null,
            slug: locSlug,
          };
        });

      const finalDefaultSlug = isHomepage
        ? "/"
        : slugMode === "separate"
        ? cleanSlugInput(separateSlugs[defaultLanguage] || "", false) || String(page.id)
        : cleanSlugInput(slug, false) || String(page.id);

      await onSave({
        id: page.id,
        templateName: isHomepage ? "startpage" : templateName,
        sectionId: sectionId || null,
        categoryIds: selectedCategoryIds,
        pageTitle: primaryTitle,
        linkDescription: primaryLinkTitle.trim() || null,
        metaTitle: primaryMetaTitle.trim() || null,
        metaDescription: primaryMetaDesc.trim() || null,
        slug: finalDefaultSlug,
        slugMode,
        activeLanguages: pageActiveLanguages,
        status,
        publicationStart: publicationStart || null,
        publicationEnd: publicationEnd || null,
        translations: translationPayload,
      });

      setSavedStatus(status);
      setSaveSuccess(true);
      setLastSavedText(t("justNowBy", { author: "Super Admin (SU)" }));
      setTimeout(() => setSaveSuccess(false), 2500);
    } finally {
      setIsSaving(false);
    }
  };

  // URL paths and formatted dates
  const createdDateFormatted = page.created_date
    ? new Date(page.created_date).toISOString().split("T")[0]
    : "2026-01-15";
  const todayFormatted = new Date().toISOString().split("T")[0];

  const cleanActiveSlug = cleanSlugInput(slug, false);
  const publicUrlPath = isHomepage
    ? "/"
    : `/${cleanActiveSlug || page.id}`;
  const systemUrlPath = isHomepage ? "/" : `/${page.id}`;

  return (
    <div className='space-y-6 max-w-6xl'>
      {/* Top Bar */}
      <PageEditorHeader
        primaryTitle={primaryTitle}
        savedStatus={savedStatus}
        statusLabel={getStatusLabel(savedStatus)}
        onBack={onBack}
      />

      {/* Main Two-Column Layout */}
      <div className='grid grid-cols-1 lg:grid-cols-3 gap-6 items-start'>
        {/* Left Column: Document Info & Metadata */}
        <div className='lg:col-span-2 space-y-3'>
          {(() => {
            const missingPageTranslationEntries: TranslateMissingBatchEntry[] = [];
            const linkSourceText = primaryLinkTitle.trim();
            const slugSourceText =
              (separateSlugs[defaultLanguage] || "").trim() || primaryTitle.trim();
            const slugContextHint = buildPageTitlesContextHint({
              defaultLanguage,
              primaryTitle,
              translations,
              activeLocales: pageActiveLanguages,
              useSamePageTitle,
            });

            if (!useSamePageTitle && primaryTitle.trim()) {
              secondaryActiveLocales.forEach((loc) => {
                if (!(translations[loc]?.pageTitle || "").trim()) {
                  missingPageTranslationEntries.push({
                    id: `pageTitle:${loc}`,
                    text: primaryTitle.trim(),
                    targetLang: loc,
                    fieldContext: "page-title",
                    label: `Title (${loc.toUpperCase()})`,
                    onApply: (val) => {
                      updateTranslation(loc, "pageTitle", val);
                      setTitleErrors((prev) => {
                        if (!(loc in prev)) return prev;
                        const next = { ...prev };
                        delete next[loc];
                        return next;
                      });
                    },
                  });
                }
              });
            }

            if (!useSameLinkTitle && linkSourceText) {
              secondaryActiveLocales.forEach((loc) => {
                if (!(translations[loc]?.linkDescription || "").trim()) {
                  missingPageTranslationEntries.push({
                    id: `linkText:${loc}`,
                    text: linkSourceText,
                    targetLang: loc,
                    fieldContext: "link-text",
                    label: `Link (${loc.toUpperCase()})`,
                    onApply: (val) => updateTranslation(loc, "linkDescription", val),
                  });
                }
              });
            }

            if (!isHomepage && slugMode === "separate" && slugSourceText) {
              secondaryActiveLocales.forEach((loc) => {
                if (!(separateSlugs[loc] || "").trim()) {
                  missingPageTranslationEntries.push({
                    id: `urlSlug:${loc}`,
                    text: slugSourceText,
                    targetLang: loc,
                    fieldContext: "slug",
                    contextHint: slugContextHint,
                    label: `Slug (${loc.toUpperCase()})`,
                    validateValue: (val) =>
                      validateSlugInput(val, {
                        currentPageId: page.id,
                        existingPages,
                      }),
                    onApply: (val) => {
                      setSeparateSlugs((prev) => ({
                        ...prev,
                        [loc]: cleanSlugInput(val, false),
                      }));
                      setSlugErrors((prev) => {
                        if (!(loc in prev)) return prev;
                        const next = { ...prev };
                        delete next[loc];
                        return next;
                      });
                    },
                  });
                }
              });
            }

            if (primaryMetaTitle.trim()) {
              secondaryActiveLocales.forEach((loc) => {
                if (!(translations[loc]?.metaTitle || "").trim()) {
                  missingPageTranslationEntries.push({
                    id: `metaTitle:${loc}`,
                    text: primaryMetaTitle.trim(),
                    targetLang: loc,
                    fieldContext: "meta-title",
                    label: `Meta Title (${loc.toUpperCase()})`,
                    onApply: (val) => updateTranslation(loc, "metaTitle", val),
                  });
                }
              });
            }

            if (primaryMetaDesc.trim()) {
              secondaryActiveLocales.forEach((loc) => {
                if (!(translations[loc]?.metaDescription || "").trim()) {
                  missingPageTranslationEntries.push({
                    id: `metaDescription:${loc}`,
                    text: primaryMetaDesc.trim(),
                    targetLang: loc,
                    fieldContext: "meta-description",
                    label: `Meta Desc (${loc.toUpperCase()})`,
                    onApply: (val) => updateTranslation(loc, "metaDescription", val),
                  });
                }
              });
            }

            const pageBatchFeedback = translator.batchFeedback["page-all-missing"];

            return (
              <div className='space-y-1.5'>
                <div className='flex flex-wrap items-center justify-between gap-2'>
                  <h2 className='text-sm font-semibold text-slate-200'>
                    {t("docInfoTitle")}
                  </h2>
                  {secondaryActiveLocales.length > 0 && (
                    <AiTranslateMissingButton
                      aiEnabled={aiEnabled}
                      sourceEmpty={
                        missingPageTranslationEntries.length === 0 &&
                        !primaryTitle.trim()
                      }
                      hasMissingTargets={missingPageTranslationEntries.length > 0}
                      sourceLang={defaultLanguage}
                      adminLanguage={effectiveAdminLanguage}
                      label={
                        effectiveAdminLanguage === "sv"
                          ? "Översätt alla saknade"
                          : "Translate all missing"
                      }
                      missingCount={missingPageTranslationEntries.length}
                      isLoading={
                        translator.batchLoadingGroup === "page-all-missing"
                      }
                      onClick={() =>
                        translator.translateMissingBatch({
                          groupKey: "page-all-missing",
                          sourceLang: defaultLanguage,
                          entries: missingPageTranslationEntries,
                        })
                      }
                    />
                  )}
                </div>
                {pageBatchFeedback && (
                  <p
                    className={`text-[11px] ${
                      pageBatchFeedback.type === "error"
                        ? "text-rose-400"
                        : "text-emerald-400"
                    }`}
                  >
                    {pageBatchFeedback.message}
                  </p>
                )}
              </div>
            );
          })()}

          <Card variant='admin' className='p-6'>
            <form onSubmit={handleSave} className='space-y-6'>
              {/* 0. Active Languages for Page */}
              <ActiveLanguagesSection
                siteLanguages={siteLanguages}
                pageActiveLanguages={pageActiveLanguages}
                defaultLanguage={defaultLanguage}
                adminLanguage={effectiveAdminLanguage}
                onToggleLanguage={togglePageLanguage}
              />

              {/* 1. Page Title & 2. Link text */}
              <PageMetadataSection
                primaryInputId={primaryInputId}
                primaryLinkId={primaryLinkId}
                defaultLanguage={defaultLanguage}
                adminLanguage={effectiveAdminLanguage}
                fieldLayouts={fieldLayouts}
                onLayoutChange={setLayout}
                pageActiveLanguages={pageActiveLanguages}
                secondaryActiveLocales={secondaryActiveLocales}
                primaryTitle={primaryTitle}
                setPrimaryTitle={setPrimaryTitle}
                primaryLinkTitle={primaryLinkTitle}
                setPrimaryLinkTitle={setPrimaryLinkTitle}
                translations={translations}
                updateTranslation={updateTranslation}
                useSamePageTitle={useSamePageTitle}
                setUseSamePageTitle={setUseSamePageTitle}
                useSameLinkTitle={useSameLinkTitle}
                setUseSameLinkTitle={setUseSameLinkTitle}
                titleErrors={titleErrors}
                setTitleErrors={setTitleErrors}
                aiEnabled={aiEnabled}
                translator={translator}
              />

              {/* 3. Slughantering / Slug Mode */}
              <SlugEditor
                pageId={page.id}
                isHomepage={isHomepage}
                defaultLanguage={defaultLanguage}
                defaultLanguageUrlPrefix={defaultLanguageUrlPrefix}
                adminLanguage={effectiveAdminLanguage}
                fieldLayouts={fieldLayouts}
                onLayoutChange={setLayout}
                pageActiveLanguages={pageActiveLanguages}
                slugMode={slugMode}
                onSlugModeChange={handleSlugModeChange}
                slug={slug}
                onSlugChange={(val) => setSlug(cleanSlugInput(val, true))}
                onSlugBlur={() => setSlug((prev) => cleanSlugInput(prev, false))}
                separateSlugs={separateSlugs}
                onSeparateSlugChange={(loc, val) => {
                  const cleaned = cleanSlugInput(val, true);
                  setSeparateSlugs((prev) => ({ ...prev, [loc]: cleaned }));
                  setSlugErrors((prev) => {
                    if (!(loc in prev)) return prev;
                    const next = { ...prev };
                    delete next[loc];
                    return next;
                  });
                }}
                onSeparateSlugBlur={(loc) => {
                  setSeparateSlugs((prev) => ({
                    ...prev,
                    [loc]: cleanSlugInput(prev[loc] || "", false),
                  }));
                }}
                slugErrors={slugErrors}
                slugValidation={slugValidation}
                primaryTitle={primaryTitle}
                slugContextHint={buildPageTitlesContextHint({
                  defaultLanguage,
                  primaryTitle,
                  translations,
                  activeLocales: pageActiveLanguages,
                  useSamePageTitle,
                })}
                existingPages={existingPages}
                aiEnabled={aiEnabled}
                translator={translator}
              />

              {/* 3b. SEO & Social Sharing */}
              <SeoSection
                primaryMetaTitleId={primaryMetaTitleId}
                primaryMetaDescId={primaryMetaDescId}
                defaultLanguage={defaultLanguage}
                adminLanguage={effectiveAdminLanguage}
                fieldLayouts={fieldLayouts}
                onLayoutChange={setLayout}
                pageActiveLanguages={pageActiveLanguages}
                secondaryActiveLocales={secondaryActiveLocales}
                primaryMetaTitle={primaryMetaTitle}
                setPrimaryMetaTitle={setPrimaryMetaTitle}
                primaryMetaDesc={primaryMetaDesc}
                setPrimaryMetaDesc={setPrimaryMetaDesc}
                translations={translations}
                updateTranslation={updateTranslation}
                titleSuffix={titleSuffix}
                aiEnabled={aiEnabled}
                translator={translator}
              />

              {/* 4. Page Template */}
              <TemplateSelector
                templateLabelId={templateLabelId}
                templateTriggerId={templateTriggerId}
                templateListboxId={templateListboxId}
                isHomepage={isHomepage}
                templateName={templateName}
                setTemplateName={setTemplateName}
                selectableTemplates={selectableTemplates}
                currentTemplateOption={currentTemplateOption}
                getTemplateLabel={getTemplateLabel}
                linkedBookingObject={linkedBookingObject}
              />

              {/* 5. Section Assignment */}
              <SectionSelector
                sectionLabelId={sectionLabelId}
                sectionTriggerId={sectionTriggerId}
                sectionListboxId={sectionListboxId}
                sectionId={sectionId}
                setSectionId={setSectionId}
                sections={sections}
              />

              {/* 6. Categories & Types Assignment */}
              <CategoriesSection
                categoryTypes={categoryTypes}
                selectedCategoryIds={selectedCategoryIds}
                setSelectedCategoryIds={setSelectedCategoryIds}
              />

              {/* 7. Published At & 8. Unpublish Date */}
              <PublicationSection
                pubStartId={pubStartId}
                pubEndId={pubEndId}
                publicationStart={publicationStart}
                setPublicationStart={setPublicationStart}
                publicationEnd={publicationEnd}
                setPublicationEnd={setPublicationEnd}
                adminLanguage={effectiveAdminLanguage}
              />
            </form>
          </Card>
        </div>

        {/* Right Column: Document Status & Activity */}
        <PageStatusSidebar
          pageId={page.id}
          status={status}
          setStatus={setStatus}
          statusOptions={statusOptions}
          getStatusLabel={getStatusLabel}
          currentTemplateLabel={getTemplateLabel(
            currentTemplateOption.id,
            currentTemplateOption.label
          )}
          templateName={templateName}
          linkedBookingObject={linkedBookingObject}
          publicUrlPath={publicUrlPath}
          systemUrlPath={systemUrlPath}
          lastSavedText={lastSavedText}
          createdDateFormatted={createdDateFormatted}
          todayFormatted={todayFormatted}
          isSaving={isSaving}
          saveSuccess={saveSuccess}
          isSlugValid={slugValidation.isValid}
          onSave={handleSave}
        />
      </div>
    </div>
  );
}
