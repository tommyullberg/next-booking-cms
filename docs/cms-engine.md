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

- `CustomLink`: Extends Tiptap's `Link` mark to register and persist stable internal CMS metadata attributes: `data-cms-link-type="page"`, `data-page-id`, and `data-page-locale`.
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

- `TextEditModal`: Supports `singleline`, `multiline`, and `richtext` editing with bilingual side-by-side `TextEditorPanel` views. Features independent per-column locale dropdowns with automatic language swap when selecting the duplicate locale, SSR-safe secondary language preference persistence under `cms_preferred_secondary_locale` (`useSecondaryLocale`), responsive layout with maximize/restore sizing (`96vw` / `92vh`), and server-authoritative `defaultLanguage` fail-closed persistence (the API returns HTTP `503` if site settings cannot be loaded or `defaultLanguage` is missing/invalid). Directional AI translation buttons are currently prepared in the header bar above the editor panels (disabled with a coming-soon label until the upcoming AI translation phase).
- `ImageEditModal`: Provides Media Library folder navigation, image uploads, external URL inputs, and alt text configuration.
- `GalleryEditModal`: Provides multi-image upload dropzone, 2-level folder filtering, drag-and-drop sorting, localized captions, and modal maximize/restore sizing.

## AI Translation Module with Cascading Fallback

To streamline multi-language operations, `packages/cms-core/src/ai/` implements a three-tier resilient translation engine:

```text
[Client / Editor triggers translation]
                  │
                  ▼
   ┌─────────────────────────────┐
   │ 1. Google Gemini 1.5 Flash  │───(Success)───► Completed
   └─────────────────────────────┘
                  │ (Error or missing API key)
                  ▼
   ┌─────────────────────────────┐
   │ 2. LibreTranslate (Local)   │───(Success)───► Completed
   └─────────────────────────────┘
                  │ (Error or unreachable host)
                  ▼
   ┌─────────────────────────────┐
   │ 3. Hugging Face Inference   │───(Success)───► Completed
   └─────────────────────────────┘
                  │ (All providers failed)
                  ▼
       [Throws Structured Error]
```

Tier 1: Google Gemini 1.5 Flash (Primary)
High-quality, context-aware translations preserving HTML/Markdown markup structures and tone.

Tier 2: LibreTranslate (First Fallback)
Open-source self-hostable translation server fallback.

Tier 3: Hugging Face Inference (Second Fallback)
Public inference API using models like Helsinki-NLP/opus-mt.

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
