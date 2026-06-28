# CMS Engine & Inline Editing

The CMS engine in `packages/cms-core` empowers developers with complete layout and styling freedom while providing content editors with an intuitive, real-time inline editing experience directly on the website frontend.

## Template Architecture & Compound Components

Dynamic content fields are declared in frontend templates using Compound Components and the Render Props pattern. This approach cleanly decouples content fetching and editing state from visual presentation, allowing components to be styled freely with Tailwind CSS without enforcing rigid DOM structures.

All page fields and galleries are synchronously provided in-memory through `CMSPageProvider` and React Context (`useCMSPage`), ensuring zero redundant network fetches when fields render or evaluate visibility.

### 1. `CMSField.Text`

Used for headlines, subtitles, plain multi-line copy, and formatted rich text body content.

- Props:
  - `nbr` (`number`): Field number scoped to the page.
  - `as` (`React.ElementType`): Semantic wrapper tag (e.g. `"h1"`, `"h2"`, `"p"`, `"div"`, `"span"`). Defaults to `"div"`.
  - `variant` (`"singleline" | "multiline" | "richtext"`): Controls the editor input and rendering pipeline. Defaults to field metadata or `"singleline"`.
  - `toolbar` (`"minimal" | "standard" | "full" | RichTextToolbarAction[]`): Toolbar configuration for `"richtext"` fields. Defaults to `"standard"`. Heading level `h1` is strictly prohibited and automatically filtered out.
  - `rows` (`number`): Initial visible row count for `"multiline"` textareas (minimum 3 in the editor panel).
  - `label` (`string`): Optional admin-only metadata label used to help editors identify fields on the page and in the modal header.
  - `className` (`string`): Optional CSS classes applied to the rendered wrapper element.
  - `fallbackToPageTitle` (`boolean`): Uses the localized page title when the text field is empty.
  - `children` (`(content: string, field: CMSPageField) => React.ReactNode`): Optional render prop for `"singleline"` and `"multiline"` fields. Fields with `variant="richtext"` always route through `RichTextRenderer` and cannot bypass sanitization with custom `children`.
- Admin-only `label` behavior: When text edit mode is active, `label` is rendered as a visual badge above the field. If `label` is omitted or blank, the on-page badge falls back to `Text #{nbr}`. In `TextEditModal`, a non-empty `label` is appended to the modal title (`Edit Textfield #{nbr} - {label}` / `Redigera textfält #{nbr} - {label}`); when omitted, the title displays only `Edit Textfield #{nbr}` / `Redigera textfält #{nbr}` without duplicating the fallback label. `label` never leaks into public HTML or stored database text values.
- Inline editing integration: When text edit mode is active, the field displays an interactive dashed outline (`outline-dashed outline-2 outline-sky-500`) with hover highlight and opens `TextEditModal`.
- Multi-language support: Content is resolved for the active locale via `CMSPageProvider`, falling back to the site default language only when rendering that default locale.

Example:

```tsx
<CMSField.Text
  nbr={1}
  as="h1"
  variant="singleline"
  label="Hero Headline"
  fallbackToPageTitle
  className="text-4xl md:text-5xl font-extrabold tracking-tight leading-tight text-slate-900 dark:text-foreground"
/>

<CMSField.Text
  nbr={2}
  as="div"
  variant="richtext"
  toolbar="standard"
  label="Main Body"
  className="max-w-3xl"
/>
```

### 2. `CMSField.Image`

Used for hero imagery, presentation photos, and banner images.

- Props: `nbr` (number), `alt` (string), `className`, `wrapperClassName`, `aspectRatio`, `maxWidth`, `children` (optional render prop function).
- Inline editing integration: When image edit mode is active, clicking the image or its placeholder triggers `ImageEditModal` with Media Library folder navigation, image upload, and alt text configuration.

Example:

```tsx
<CMSField.Image
  nbr={1}
  alt={page.page_title}
  wrapperClassName="overflow-hidden rounded-3xl border border-neutral-300 dark:border-border bg-neutral-100 dark:card p-2 shadow-2xl"
  className="w-full h-auto object-cover rounded-2xl max-h-[480px]"
/>
```

### 3. `CMSField.Gallery`

Used for multi-image photo galleries with lightbox viewing and reordering.

- Props: `nbr` (number), `layout` (`"grid"` | `"bento"` | `"carousel"`), `columns` (2 | 3 | 4), `aspectRatio` (`"16/9"` | `"4/3"` | `"3/2"` | `"1/1"`), `captionPosition` (`"lightbox"` | `"both"` | `"hidden"`), `showThumbnails` (boolean), `className`.
- Global settings fallback: Resolves layout, columns, aspect ratio, caption position, and thumbnail strip options from global CMS settings in `settings-view.tsx` if not explicitly overridden by template props.
- Inline editing integration: In image edit mode, clicking the gallery or its configuration placeholder opens `GalleryEditModal` featuring multi-file dropzone upload, 2-level folder filtering, drag-and-drop sortable thumbnail reordering, per-image localized captions with AI translation buttons, and modal maximize/restore sizing.
- Lightbox: Built-in Fancybox-style fullscreen overlay with zoom toggle, thumbnails bar, keyboard navigation (Escape, Left/Right arrows), and touch support.

Example:

```tsx
<CMSField.Gallery nbr={1} />
```

### 4. `CMSField.Group` (or `CMSField.FieldGroup`)

A smart conditional rendering container that eliminates empty container boxes, leftover borders, margins, or paddings when specified CMS fields are empty.

Supported properties:

- `texts`: Array of text field numbers to monitor, e.g. `[3, 4]`.
- `images`: Array of image field numbers to monitor, e.g. `[1]`.
- `galleries`: Array of gallery field numbers to monitor, e.g. `[1]`.
- `match`: `"any"` (default — visible if at least one field has content) or `"all"` (visible only if all specified fields have content).
- `as`: Optional DOM element type, e.g. `'section'`, `'div'`, `'article'`. If omitted and `className` is present, defaults to `'div'`; if both are omitted, acts as a pure React Fragment wrapper.
- `className`: Optional CSS classes applied to the container.

Behavior and visibility rules:

- Visitor behavior: Returns `null` when monitored fields have no content, ensuring zero leftover markup, borders, shadows, or spacing gaps in the DOM.
- Editor behavior: Automatically stays visible in edit mode (`isAdmin && mode !== "normal"`) so content editors can always see and click empty field placeholders to add content.

Example as a `<section>` replacement:

```tsx
<CMSField.Group
  as="section"
  texts={[3, 4]}
  className="space-y-3 max-w-3xl rounded-3xl border border-neutral-300 dark:border-border bg-neutral-100 dark:bg-card/60 p-6 sm:p-8 shadow-md border-l-4 border-l-sky-600 dark:border-l-sky-500"
>
  <CMSField.Text
    nbr={3}
    as="h2"
    className="text-xl font-bold tracking-tight text-slate-900 dark:text-foreground"
  />
  <CMSField.Text
    nbr={4}
    as="div"
    className="text-sm text-slate-700 dark:text-muted-foreground leading-relaxed"
  />
</CMSField.Group>
```

Example wrapping a gallery:

```tsx
<CMSField.Group as="section" galleries={[1]} className="space-y-4">
  <CMSField.Gallery nbr={1} />
</CMSField.Group>
```

### 5. `CMSField.Navigation` and Render Props

Provides full template control over navigation menu markup and accessibility semantics.

Example:

```tsx
<CMSField.Navigation nbr={1}>
  {(links) => (
    <nav aria-label="Footer links">
      <ul className="flex items-center gap-6">
        {links.map((link) => (
          <li key={link.id}>
            <a href={link.link_url} className="text-sm font-medium hover:text-sky-600">
              {link.link_text}
            </a>
          </li>
        ))}
      </ul>
    </nav>
  )}
</CMSField.Navigation>
```

### 6. Page Template Registry (`CMS_PAGE_TEMPLATES`)

Each frontend application (`apps/lullyhill`, `apps/demo`, or future tenant templates) defines its available page templates in `src/templates/index.tsx` exporting:

- `CMS_PAGE_TEMPLATES`: An array of `ProjectTemplateDefinition` mapping each template ID to its React component, display label, and optional description.
- `CMS_PAGE_TEMPLATE_OPTIONS`: Plain serializable metadata passed to `<AdminApp availableTemplates={CMS_PAGE_TEMPLATE_OPTIONS} />` in `src/app/admin/page.tsx`.

Adding a new custom template requires only two steps:

1. Create the React template component in `src/templates/`.
2. Register it in `CMS_PAGE_TEMPLATES` in `src/templates/index.tsx`.

The template is then immediately selectable in `/admin` when creating or editing pages, and resolves seamlessly on the frontend without changing any core CMS packages or database schemas.

## Tiptap Rich Text Editor & Safe Rendering

Rich text editing and public rendering live in `packages/cms-core/src/components/rich-text/` and enforce strict XSS protection, semantic heading hierarchy, and deterministic internal CMS linking.

### Editor Components & Toolbar Presets

- `RichTextEditor`: Built on Tiptap via `buildRichTextExtensions()` (`StarterKit` configured with heading levels `[2, 3, 4]` only and `link: false, underline: false` to prevent Tiptap v3 duplicate extension registrations, alongside explicit `Underline`, `Placeholder`, and `CustomLink`). Emits normalized HTML (empty string when the document is empty) and synchronizes external content updates safely when unfocused.
- `RichTextToolbar`: Accessible toolbar (`role="toolbar"`) driven by `resolveToolbarActions()`. Heading level `h1` is strictly prohibited and stripped even if supplied inside a custom `RichTextToolbarAction[]` array.
  - `minimal`: `bold`, `italic`, `link`, `clearMarks`, `html`.
  - `standard`: `h2`, `h3`, `bold`, `italic`, `underline`, `bulletList`, `orderedList`, `link`, `clearMarks`, `html`.
  - `full`: `h2`, `h3`, `h4`, `bold`, `italic`, `underline`, `strike`, `bulletList`, `orderedList`, `blockquote`, `horizontalRule`, `link`, `clearMarks`, `html`.
- `HtmlSourceDialog`: Allows inspecting and editing raw HTML source. Input is always passed through `sanitizeRichTextHtml()` (`isomorphic-dompurify`) before being applied back to the editor.

### Smart Internal Linking & `pageLinkMap`

- `CustomLink`: Extends Tiptap's `Link` mark to register and persist stable internal CMS metadata attributes: `data-cms-link-type="page"`, `data-page-id`, and `data-page-locale`. Overrides `parseHTML()` and `renderHTML()` so `href`-less internal CMS page links loaded from storage are preserved as active link marks in Tiptap instead of being silently dropped by the default `a[href]` rule.
- `SmartLinkModal`: Unified modal for internal CMS pages (with live search and required target-locale selection from the page's active languages) as well as external `https://`/`http://`, `mailto:`, and `tel:` links. Blocks protocol-relative (`//...`) and unsafe URL schemes. When opened from `RichTextEditor`, the editor captures a ProseMirror `SelectionBookmark` so the link mark is restored cleanly onto the exact original selection after modal interaction.
- Server-side `pageLinkMap` loading: `getPageLinkMapAction({ isAdmin })` fetches page link metadata in a single Prisma query (no N+1 lookups) and maps entries by both numeric and string ID. For public visitors (`isAdmin: false`), server-side visibility rules (`isPageVisibleToVisitor`) and active-language translation filtering prevent unpublished or inactive locale metadata from leaking. Administrators (`isAdmin: true`) receive all pages so links can be prepared for draft or scheduled content.

### Safe Rendering (`RichTextRenderer`)

- Zero `dangerouslySetInnerHTML`: HTML is first sanitized with `isomorphic-dompurify` using explicit allowlists (`ALLOWED_RICH_TEXT_TAGS`, `ALLOWED_RICH_TEXT_ATTR`, and `ALLOW_DATA_ATTR: false` so only the three CMS link data attributes are permitted), then transformed into genuine React elements via `html-react-parser`.
- Scoped typography: Output is wrapped in `.cms-rich-text`, keeping all heading, list, blockquote, code, horizontal rule, and link styles isolated without polluting global HTML element styles.
- Fail-closed internal links: Internal CMS links (`data-cms-link-type="page"` or `data-page-id`) never trust the stored `href`. URLs are resolved synchronously from `pageLinkMap` and `getPageUrl()`. If the target page is deleted, unpublished, missing the requested locale, or unavailable, `RichTextRenderer` renders a harmless non-clickable `<span>` instead of falling back to `href="#"` or an external link.
- Safe external links: External URLs are validated with `isSafeUrl()` (rejecting `javascript:`, `vbscript:`, `data:`, `file:`, and protocol-relative `//` URLs). Stored `rel` attributes are never trusted; external links opening in a new tab always enforce `target="_blank"` and `rel="noopener noreferrer"`. Mailto and tel links render without `target="_blank"`.

## State Management and Inline Editor

Inline editing state is centrally managed via a Zustand store (`useEditorStore`):

- `mode`: `'normal'`, `'text'`, `'image'`, or `'administration'`.
- `selectedField`: Currently selected field metadata and active values.
- `activeLocale`: Active editing language code (e.g. `'sv'`, `'en'`, `'de'`).
- `isModalOpen`: Controls dialog visibility.

### Floating Toolbar (`InlineEditor`)

When an administrator is authenticated, a floating dock appears at the bottom of the viewport:

- Toggles between browse mode (`normal`), text edit mode (`text`), image/gallery edit mode (`image`), and admin mode (`administration`).
- Switches language context with instant live preview.
- Provides a one-click shortcut to the full `/admin` dashboard.

### Editor Modals

Dedicated modal dialogs handle rich interactions using shared Radix UI `Dialog` components, standard `FormField` containers, and `ConfirmProvider`:

- `TextEditModal`: Supports `singleline`, `multiline`, and `richtext` editing with bilingual side-by-side `TextEditorPanel` views. Features independent per-column locale dropdowns with automatic language swap when selecting the duplicate locale, SSR-safe secondary language preference persistence under `cms_preferred_secondary_locale` (`useSecondaryLocale`), responsive layout with maximize/restore sizing (`96vw` / `92vh`), and server-authoritative `defaultLanguage` fail-closed persistence (the API returns HTTP `503` if site settings cannot be loaded or `defaultLanguage` is missing/invalid). Directional AI translation buttons sit directly above their respective editor columns (left-aligned for left-to-right, right-aligned on desktop for right-to-left) and stay highlighted in emerald green while translating or displaying suggestions. Suggestions open in `TranslationCandidatesPanel` as an overlay over the target editor panel (defaulting to `Arrows` mode before `List`, persisted in `localStorage` under `cms_ai_candidates_view_mode`), keeping the source editor unobstructed, confirming before overwriting non-empty target content, and never auto-saving to the database. HTTP `503`, timeout, and `429` errors show concise actionable messages with an inline `Try again` / `Försök igen` button.
- `ImageEditModal`: Provides Media Library folder navigation, image uploads, external URL inputs, and alt text configuration.
- `GalleryEditModal`: Provides multi-image upload dropzone, 2-level folder filtering, drag-and-drop sorting, localized captions, and modal maximize/restore sizing.

## AI Translation Module (Admin-Configured Provider)

`packages/cms-core/src/ai/` provides a single-provider AI translation engine with no cross-provider fallback chain. Administrators configure their preferred provider, model, alternative count (1 or 3), and API key directly in CMS Settings (`AiTranslationSettingsCard`), or provide credentials via environment variables.

### Supported Providers

- **Google Gemini** (`GEMINI_API_KEY`): Uses `x-goog-api-key` header (never query string), JSON candidate output, default `gemini-flash-lite-latest` (evergreen rolling alias available on both Free and Paid tiers, no hardcoded version numbers).
- **OpenAI** (`OPENAI_API_KEY`): Chat Completions API with `response_format: { type: "json_object" }`; model list is fetched dynamically after an API key is configured (no hardcoded version defaults).
- **Anthropic Claude** (`ANTHROPIC_API_KEY`): Messages API with `anthropic-version: 2023-06-01`; model list is fetched dynamically after an API key is configured (no hardcoded version defaults).
- **DeepL** (`DEEPL_API_KEY`): Automatically selects free (`:fx`) vs pro host, sends `tag_handling: "html"` for `richtext`, and returns a single direct translation (`quality_optimized` or `latency_optimized`).

### Key Capabilities & Security

- **Encrypted API key storage**: Admin-saved keys are encrypted at rest in the `settings` table with AES-256-GCM (`v1:<iv>:<tag>:<ciphertext>`, derived from `CMS_ENCRYPTION_KEY` or `NEXTAUTH_SECRET`). Public `GET /api/cms/settings` exposes only non-sensitive metadata (`enabled`, `provider`, `model`, `variantCount`, `configured`). Switching providers clears any stored key for the previous provider.
- **Dynamic text-only model discovery (persistent cache + manual refresh)**: `GET`/`POST /api/cms/ai/models` fetches live models per provider, strictly filters to active text-generation models (excluding image/Nano Banana, audio/Lyria, transcribe, omni, live, decision, agent, and retired legacy Gemini 1.x/2.x models), caches them persistently in `ai_translation_models_cache` until an administrator clicks Refresh models (zero automatic upstream calls on settings page visit), avoids hardcoded numbered versions in fallbacks (Gemini keeps rolling `*-latest` aliases; OpenAI/Anthropic start empty until a key is saved), and refreshes automatically once when saving a new API key.
- **Test & Status panel with bounded activity log**: CMS Settings displays the explicitly saved model badge (plus an unsaved-change indicator), a configurable `Request Timeout` select (`20s`, `35s`, `60s`, `90s`, `120s`, used for both connection tests and translations), a dedicated Test & Status section showing the 4 latest timestamps (`yyyy-MM-dd HH:mm:ss` for test success/error and translation success/error), a bounded 150-entry activity log (`ai_translation_logs`) with expand/collapse and clear actions, and a one-click Retry with double timeout button (up to 140s) on timeout errors.
- **Adaptive 1–3 translation suggestions**: Prompts request between 1 and 3 genuinely distinct translations when enabled, avoiding padded duplicates on short titles or single words. Style labels (e.g. `natural`, `inviting`, `concise`, `formal`) are requested only when genuinely distinct and sanitized server-side; candidates without a label fall back to `Alt. 1`, `Alt. 2`, `Alt. 3`. If a provider returns 1 translation (or DeepL is active), it is applied directly after confirming overwrite of non-empty target content; when 2–3 suggestions are returned, `TranslationCandidatesPanel` renders safe compact previews directly over the target editor panel (defaulting to `Arrows` view before `List`, persisted in `localStorage`).
- **HTML, Smart Link preservation & automatic link localization**: For `richtext` fields, prompts prohibit inventing or removing links and instruct the model to translate visible text inside existing `<a>` tags while leaving link attributes intact. After sanitization via `sanitizeRichTextHtml()`, `localizeInternalLinksInHtml()` (`packages/cms-core/src/ai/link-localizer.ts`) inspects internal links against `pageLinkMap`: CMS smart links (`data-cms-link-type="page"` / `data-page-id`) have `data-page-locale` and `href` updated to the matching active target-language page when available, and root-relative paths (e.g. `/sv/om-oss` or `/om-oss`, preserving query strings and `#hash` fragments) are rewritten to the target-language URL (e.g. `/en/about`) when that page exists and is active in the target language. External URLs, `mailto:`, `tel:`, and unmatched or unavailable links are left untouched.
- **Structured field contexts & single-call batch translation**: Both `POST /api/cms/translate` and `POST /api/cms/translate/batch` support explicit `fieldContext` values (`section_name`, `page_title`, `link_text`, `slug`, `meta_title`, `meta_description`, `general`) and an optional `contextHint` (max `500` chars, used to pass page titles so proper nouns in slugs are preserved instead of translated). `postProcessTranslationCandidates()` strips accidental HTML on plain fields and applies `cleanSlugInput()` for `slug` values while preserving `/` subdirectory hierarchies. `POST /api/cms/translate/batch` accepts up to `40` items / `25,000` total characters and executes in a single upstream LLM request (Gemini, OpenAI, Anthropic) or one array batch call per target locale (DeepL), recording a single activity log entry.
- **Admin inline AI popovers & independent view-mode persistence**: Reusable Alt 1 components in `packages/cms-core/src/admin/components/ai-field-translator.tsx` (`AiFieldTranslateButton`, `AiTranslateMissingButton`, `AiFieldSuggestionsPopover`, `useStructuredFieldTranslator`) power Sections (edit & create), Pages Create Modal, and Page Editor (Page Title, Link Text — automatically skipped by top-level `Translate all missing` when the primary link text is empty — separate URL Slugs forwarding `buildPageTitlesContextHint()`, Meta Title, and Meta Description). Suggestion layout preferences (`list` vs `arrows`) are persisted independently in `localStorage` across four keys:
  - `cms_ai_candidates_view_mode_singleline` (default `"list"`, inline `TextEditModal` single-line fields)
  - `cms_ai_candidates_view_mode` (default `"arrows"`, inline `TextEditModal` multi-line / rich-text fields)
  - `cms_ai_admin_fields_view_mode_singleline` (default `"list"`, structured admin single-line fields)
  - `cms_ai_admin_fields_view_mode_multiline` (default `"arrows"`, structured admin multi-line fields such as Meta Description)
- **Endpoint authorization**: `POST /api/cms/translate` and `POST /api/cms/translate/batch` require `SUPERADMIN`, `ADMIN`, or `EDITOR` (`verifyAdminAuth`) and validate locales, format, `fieldContext`, `contextHint`, and length limits (`<= 20,000` chars single, `<= 40` items / `<= 25,000` total chars batch). `GET`/`POST /api/cms/ai/settings`, `POST /api/cms/ai/test`, and `GET`/`POST /api/cms/ai/models` are restricted to `SUPERADMIN` and `ADMIN`.

## SEO & Dynamic Page Metadata

Global title branding and dynamic per-page HTML metadata are centralized in `packages/cms-core`:

- **Site-wide `titleSuffix`**: Configured in CMS Settings under **SEO & Page Title** (`setting_key: "title_suffix"`), with a live preview in Settings and an `Auto-suffix` badge inside Page Editor's `SeoSection` so editors do not duplicate the suffix inside individual page titles.
- **Metadata builders (`packages/cms-core/src/utils/metadata.ts`)**: `formatPageTitleWithSuffix()` appends the configured suffix while avoiding duplicate suffixes, and `buildCmsPageMetadata()` constructs Next.js `Metadata` (`title` and `description`) from localized `meta_title` (falling back to localized `page_title`) and localized `meta_description`. Both `apps/demo` and `apps/lullyhill` wire `generateMetadata` on `page.tsx` and `[...slug]/page.tsx`.
- **Auto-translation protection**: `PublicLanguageSwitcher` applies `translate="no"` and the `notranslate` class so browser translation plugins do not alter language codes or switcher labels.

## URL Routing, Slugs & Multilingual Architecture

The platform provides a centralized, deterministic URL generator and route parser:

### 1. Global Settings
- **Site Default Language**: Configured in CMS Settings (not hardcoded). The default language cannot be deselected unless another language is selected as default.
- **Default Language URL Prefix**:
  - `with-prefix` (Recommended default for new installations): All languages, including the default language, include a language prefix in the URL (e.g. `/sv/sommarstugan`, `/en/summer-cottage`).
  - `without-prefix`: The site default language is served directly without prefix (e.g. `/sommarstugan`, `/en/summer-cottage`).

### 2. Page Editor Configuration
- **Active Languages per Page**: Admins select which languages a page is published in. Unselected languages are completely hidden in the editor to reduce cognitive load.
- **Mandatory Page Title**: Page title is validated as required across all active languages.
- **Slug Mode**:
  - `separate` (Default for new pages): Each active language has its own localized slug (`/sv/stugor`, `/en/cabins`).
  - `same`: All languages share a single slug segment, while language prefixes remain distinct (`/sv/stugor`, `/en/stugor`).
- **Section Selection**: Native HTML select is replaced with an accessible, styled dropdown with `FolderTree` icon, matching the Page Template select.

### 3. Central Routing Modules
- `getPageUrl(...)`: Generates canonical localized URLs for public routing, navigation menus, internal links, and previews.
- `parsePublicRoutePath(...)`: Extracts target locale, slug, homepage status, and determines canonical redirect flags for both tenant applications.

### 4. Public Language Switcher (`PublicLanguageSwitcher`)
- Shared visitor component in `packages/cms-core/src/components/public-language-switcher.tsx`, supporting `variant="dropdown"` (compact Globe + uppercase language code trigger `SV ▾` with flag + native language names in header) and `variant="mobile"` (compact flag + adaptive language buttons inside `MobileMenu`, showing full native names for `<= 2` options, 3-char abbreviations for `3`, 2-char ISO codes for `4`, and flag-only buttons for `5+`, always keeping full `aria-label` and tooltip text).
- Driven by `page.language_context` (attached in `resolvePageBySlugOrIdAction`) and `buildLanguageSwitcherModel()`, strictly respecting global `activeLanguages`, per-page `active_languages`, `defaultLanguage`, `defaultLanguageUrlPrefix`, and `slug_mode`.
- Configurable under CMS Settings → **Site Language Configuration** (`language_switcher_settings`):
  - **Unavailable languages on current page**: `"hide"` (default — displays only languages active for the current page) or `"home-fallback"` (displays all site languages and links unavailable page languages to the homepage with an explanatory tooltip, omitting any locale that is not active on the homepage in `pageLinkMap`).
  - **Keep switcher visible on single-language pages** (`showWhenSinglePageLanguage`, default `false`): keeps a compact read-only indicator with tooltip on pages with only 1 active language when the site has 2+ globally active languages. When the entire site uses only 1 language, the switcher is always hidden.

### 5. Multilingual Public Navigation (`buildLocalizedNavigationSections`)
- Pure helper module in `packages/cms-core/src/utils/navigation.ts` (exported from `@next-booking/cms-core`), wired into `getPublicNavigationSectionsAction` and `resolvePageBySlugOrIdAction`.
- Translates top-menu links, mobile-menu section headings and subpages, menu UI chrome (`getNavigationUiCopy`: `Menu`/`Meny`, ARIA labels, theme label, fallback tooltips), footer home link, and footer page title (`resolveLocalizedPageTitle`).
- Uses `section.translations[locale]` for section names, `page.translations[locale]` (`link_description` or `page_title`) for subpage labels (preserving custom default-language menu title overrides without overwriting secondary locales), and `getPageUrl()` for locale-aware URLs.
- Configurable under CMS Settings → **Site Language Configuration** (`navigation_language_settings`):
  - **Show untranslated sections** (`showUntranslatedSections`, default `false`): when off, non-root sections lacking a translated name or active start page in the requested locale are hidden; when on, they remain visible and link to the page's default language (or first active language) with a compact fallback locale badge and tooltip.
  - **Show untranslated subpages** (`showUntranslatedSubpages`, default `false`): when off, menu subpages not active in the requested locale are hidden; when on, they remain visible and link to the page's default language (or first active language) with a fallback locale badge and tooltip.

### 6. Public Visitor i18n (`packages/cms-core/src/i18n/public/`)
- Dedicated visitor-facing translation layer completely isolated from the admin `next-intl` provider so `InlineEditor` modals and toolbars stay in `adminLanguage` while public visitor views follow the page's active locale.
- Covers all 6 CMS visitor languages (`sv`, `en`, `de`, `fi`, `no`, `da`) in `packages/cms-core/src/i18n/public/messages/*.json` with strict automated parity tests (`public-i18n.test.ts` validating matching nested keys, array lengths, non-empty strings, and `{placeholder}` tokens).
- Mounted automatically via `PublicIntlProvider` inside `CMSPageProvider` (`usePublicLocale()`, `usePublicMessages()`, `usePublicTranslations()`).
- Powers `AvailabilitySearch`, `UnitCalendar` / `UnitCalendarView` / `UnitCalendarInteract`, `DatePicker`, `CMSGalleryField` lightbox, `PublicLanguageSwitcher`, navigation UI chrome (`getNavigationUiCopy`), `ThemeToggle`, and booking unit hero spec badges (`beds`, `m²`, `petsAllowed`).
