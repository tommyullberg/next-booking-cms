<div align="center">

# NEXTBOOKING CMS

**Modular Headless CMS &amp; Direct-Booking Engine**

Built with Next.js 16, React 19, TypeScript, PostgreSQL 18, Prisma 7, Tailwind CSS v4, NextAuth v4, and Tiptap v3.

<p>
  <img src="https://img.shields.io/badge/Next.js-16-000000?style=flat-square&logo=nextdotjs&logoColor=white" alt="Next.js 16" />
  <img src="https://img.shields.io/badge/React-19-149ECA?style=flat-square&logo=react&logoColor=white" alt="React 19" />
  <img src="https://img.shields.io/badge/TypeScript-Strict-3178C6?style=flat-square&logo=typescript&logoColor=white" alt="TypeScript Strict" />
  <img src="https://img.shields.io/badge/PostgreSQL-18-4169E1?style=flat-square&logo=postgresql&logoColor=white" alt="PostgreSQL 18" />
  <img src="https://img.shields.io/badge/Prisma-7-2D3748?style=flat-square&logo=prisma&logoColor=white" alt="Prisma 7" />
  <img src="https://img.shields.io/badge/Tailwind_CSS-v4-06B6D4?style=flat-square&logo=tailwindcss&logoColor=white" alt="Tailwind CSS v4" />
  <img src="https://img.shields.io/badge/NextAuth-v4-000000?style=flat-square&logo=auth0&logoColor=white" alt="NextAuth v4" />
  <img src="https://img.shields.io/badge/Tiptap-v3-111827?style=flat-square" alt="Tiptap v3" />
  <img src="https://img.shields.io/badge/next--intl-i18n-0EA5E9?style=flat-square" alt="next-intl" />
  <img src="https://img.shields.io/badge/AI_Integration-Multi--Provider-7C3AED?style=flat-square&logo=googlegemini&logoColor=white" alt="AI Integration Multi-Provider" />
  <img src="https://img.shields.io/badge/Zustand-5-443E38?style=flat-square" alt="Zustand 5" />
  <img src="https://img.shields.io/badge/TanStack_Query-5-FF4154?style=flat-square&logo=reactquery&logoColor=white" alt="TanStack Query 5" />
  <img src="https://img.shields.io/badge/Node.js-24_LTS-5FA04E?style=flat-square&logo=nodedotjs&logoColor=white" alt="Node.js 24 LTS" />
</p>

</div>

<br />

<img src="docs/screenshots/00-showcase-collage.png" alt="NextBooking CMS Showcase Collage" width="100%" />

## Overview

NextBooking CMS is a modular headless CMS and direct-booking engine built in a Next.js monorepo. All backend logic, database access, authentication, inline editing tools, booking workflows, and the administration interface live inside a centralized core package (`packages/cms-core`), while each client application (`apps/demo`, `apps/lullyhill`) provides its own public templates, design tokens, environment configuration, and isolated database seed data.

---

<details open>
<summary><strong>Key Features</strong></summary>

<br />

- **Monorepo multi-site architecture**: Shared engine in `packages/cms-core` powering independent client apps (`apps/demo`, `apps/lullyhill`) with isolated PostgreSQL databases and custom public templates.
- **Inline bilingual Tiptap CMS**: Click-to-edit text fields (`singleline`, `multiline`, `richtext` with `minimal`/`standard`/`full` toolbar presets), smart internal CMS links resolved dynamically by page ID (including `href`-less link preservation in Tiptap), HTML source editing, DOMPurify sanitization, and side-by-side multi-language editing with swap protection.
- **AI-assisted translation &amp; smart link localization**: Admin-configured single-provider translation (Google Gemini, OpenAI, Anthropic Claude, DeepL) with AES-256-GCM encrypted API keys, dynamic text-only model discovery with persistent caching, configurable request timeouts, and a Test &amp; Status activity log. Directional editor buttons open a compact target-panel overlay (`Arrows`/`List` with independent `localStorage` persistence for single-line `List` default vs multi-line `Arrows` default) with 1–3 adaptive suggestions, honest optional style labels, overwrite confirmation, and retryable 503/429/timeout handling. Structured admin field translation adds inline AI popovers and single-call batch translation (`POST /api/cms/translate/batch` / `Translate all missing`) across Sections, Pages Create Modal, and Page Editor (Page Title, Link Text with automatic empty-field skip, multi-level URL Slugs preserving `/` hierarchies and proper nouns via `contextHint` and `cleanSlugInput`, and SEO Meta Title/Description). A deterministic HTML link localizer automatically maps both CMS page-ID smart links and root-relative `/locale/slug` links (preserving query strings and hash fragments) to the matching active target-language page.
- **Site-wide SEO metadata**: Admin-configurable global `titleSuffix` in CMS Settings (with live preview and Page Editor `Auto-suffix` indicator) wired into dynamic Next.js `generateMetadata` (`<title>` and `<meta name="description">`) across all public routes via `buildCmsPageMetadata()`.
- **Public visitor i18n &amp; multilingual navigation**: Isolated visitor-side translation layer (`packages/cms-core/src/i18n/public/messages/*.json` covering `sv`, `en`, `de`, `fi`, `no`, `da` with automated parity tests) mounted via `PublicIntlProvider` inside `CMSPageProvider` so `InlineEditor` keeps the admin's language while visitor calendars, search forms, `DatePicker`, gallery lightbox, theme toggles, and booking unit badges follow the active page locale. Paired with localized top/mobile menus and footers (admin-configurable visibility/fallback for untranslated sections and subpages) and the compact Globe + code language switcher (`SV ▾`, with adaptive mobile label tiers).
- **Direct booking engine &amp; iCal calendar sync**: Flexible-date availability search (`± 2 days`), seasonal pricing matrices, optional add-ons, interactive unit availability calendars with split turnover half-days, external iCal calendar import (including one-way OTA feeds such as Booking.com), and `.ics` feed export.
- **Security &amp; RBAC**: NextAuth v4 authentication with role-based access control (`SUPERADMIN`, `ADMIN`, `EDITOR`), centralized admin route middleware, AES-256-GCM secret encryption for admin-stored provider keys, server-authoritative language validation, API-level input validation, and 263 unit tests across 62 suites.

</details>

<details open>
<summary><strong>Tech Stack</strong></summary>

<br />

| Layer | Technologies |
| --- | --- |
| **Framework &amp; Language** | Next.js 16, React 19, TypeScript (Strict) |
| **Styling &amp; UI** | Tailwind CSS v4, Radix UI primitives, Lucide Icons |
| **Database &amp; ORM** | PostgreSQL 18, Prisma 7 (`@prisma/adapter-pg`) |
| **Auth &amp; i18n** | NextAuth v4, `next-intl` |
| **Editor &amp; Sanitization** | Tiptap v3, `isomorphic-dompurify`, `html-react-parser` |
| **AI Translation** | Google Gemini, OpenAI, Anthropic Claude, DeepL (AES-256-GCM key storage) |
| **State &amp; Data Fetching** | Zustand 5, TanStack Query 5 |

</details>

<details>
<summary><strong>Architecture &amp; Documentation</strong></summary>

<br />

<img src="docs/diagrams/system-architecture.png" alt="NextBooking CMS System and Monorepo Architecture" width="100%" />

<table>
  <tr>
    <td width="50%" valign="top">
      <a href="docs/api-and-security.md">
        <img src="docs/diagrams/security-rbac-flow.png" alt="Authentication, RBAC and Defense-in-Depth Security Flow" width="100%" />
      </a>
      <p align="center"><sub><strong>Auth, RBAC &amp; Security</strong> &mdash; NextAuth v4 JWT flow, 4-tier role matrix, AES-256-GCM secret storage, and fail-closed guards</sub></p>
    </td>
    <td width="50%" valign="top">
      <a href="docs/api-and-security.md">
        <img src="docs/diagrams/api-architecture.png" alt="Unified CMS API Architecture" width="100%" />
      </a>
      <p align="center"><sub><strong>Unified API Surface</strong> &mdash; Catch-all <code>/api/cms/[...slug]</code> router across 5 domains with verified access tiers</sub></p>
    </td>
  </tr>
</table>

<br />

```text
next-booking-cms/
├── apps/
│   ├── demo/                  # Reference client site (port 3000, isolated DB)
│   └── lullyhill/             # Production client site (port 3001, isolated DB)
├── packages/
│   ├── cms-core/              # Shared CMS engine, admin panel, Tiptap editor, AI translation, booking & iCal logic
│   ├── config-tailwind/       # Shared Tailwind configuration
│   └── config-typescript/     # Shared tsconfig presets
├── docs/
│   ├── screenshots/           # README showcase collage & UI captures
│   ├── architecture.md
│   ├── booking-ical.md
│   ├── cms-engine.md
│   ├── database.md
│   ├── deployment.md
│   └── local-development.md
└── package.json               # Turborepo workspaces & scripts
```

### Technical Guides

- [Architecture](./docs/architecture.md)
- [API &amp; Security](./docs/api-and-security.md)
- [CMS Engine](./docs/cms-engine.md)
- [Booking &amp; iCal](./docs/booking-ical.md)
- [Database](./docs/database.md)
- [Local Development](./docs/local-development.md)
- [Deployment](./docs/deployment.md)

</details>

<details>
<summary><strong>Quick Start &amp; Local Development</strong></summary>

<br />

```bash
npm install
npm --workspace=@next-booking/cms-core run db:generate
npm run seed:demo
npm run dev
```

By default, `apps/demo` runs on `http://localhost:3000` and `apps/lullyhill` runs on `http://localhost:3001`. See [Local Development](./docs/local-development.md) for environment variable setup and database separation details.

</details>

<details>
<summary><strong>Project Status &amp; Roadmap</strong></summary>

<br />

Work in progress. Core CMS architecture, inline bilingual Tiptap editing, AI-assisted translation with structured admin batch translation and smart link localization, site-wide `titleSuffix` metadata, 6-language public visitor i18n, multilingual public navigation and visitor language switcher, public demo templates, the booking/iCal engine, and 263 unit tests (62 suites) are in place.

Upcoming work covers:

- Dedicated SEO &amp; social metadata track (canonical permalinks, multilingual `hreflang`, OpenGraph/Facebook/Instagram/Twitter share images, per-page `robots`, dynamic `sitemap.xml` / `robots.txt`, and JSON-LD structured data).
- iCal synchronization hardening and conflict reporting refinements.
- Production readiness checks (containerization, object storage, transactional email, and dependency/security updates).

</details>

<details open>
<summary><strong>Screenshots Gallery</strong></summary>

<br />

#### Public Site &amp; Visitor Booking Search

Visitors can find and book stays through two complementary flows: a flexible-date multi-unit availability search (`AvailabilitySearch`) and a direct interactive unit calendar (`UnitCalendar`) on each property page.

<table>
  <tr>
    <td width="50%" valign="top">
      <img src="docs/screenshots/public-home-light.png" alt="Public startpage in light mode with hero banner and availability search" width="100%" />
      <p align="center"><sub><strong>Startpage (Light Mode)</strong> &mdash; Full-bleed hero banner, neutral light theme, and overlapping flexible-date availability search</sub></p>
    </td>
    <td width="50%" valign="top">
      <img src="docs/screenshots/public-search-results.png" alt="Availability search results showing matching accommodations, prices, and booking buttons" width="100%" />
      <p align="center"><sub><strong>Flexible-Date Search Results</strong> &mdash; Multi-unit matching with guest/pet filters, <code>&plusmn; 2 days</code> alternatives, stay totals, and booking actions</sub></p>
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <img src="docs/screenshots/public-unit-dark.png" alt="Booking unit page in dark mode with hero banner, details, and availability calendar" width="100%" />
      <p align="center"><sub><strong>Booking Unit Page (Dark Mode)</strong> &mdash; Strandvillan hero banner, capacity badges, property details, and calendar header</sub></p>
    </td>
    <td width="50%" valign="top">
      <img src="docs/screenshots/public-unit-calendar.png" alt="Strandvillan unit booking calendar displaying July 2026 booked weeks and turnover days" width="100%" />
      <p align="center"><sub><strong>Interactive Unit Calendar</strong> &mdash; July 2026 booked weeks, available periods, split half-day turnover dates, and legend</sub></p>
    </td>
  </tr>
</table>

<br />

#### Inline Bilingual Editing &amp; AI Translation

<table>
  <tr>
    <td width="50%" valign="top">
      <img src="docs/screenshots/inline-editor-bilingual.png" alt="Bilingual Tiptap inline text edit modal on /om-oss with Swedish smart link and empty English editor" width="100%" />
      <p align="center"><sub><strong>Bilingual Tiptap Rich Text Modal</strong> &mdash; Side-by-side Swedish and English editors on <code>/om-oss</code> with preserved blue smart internal links, independent locale selectors, field labels, and aligned translation controls</sub></p>
    </td>
    <td width="50%" valign="top">
      <img src="docs/screenshots/inline-editor-ai-translation.png" alt="Active AI translation suggestions overlay in Arrows mode with localized link" width="100%" />
      <p align="center"><sub><strong>AI Translation Suggestions Overlay (Arrows Mode)</strong> &mdash; Active green <code>Translate Sv &rarr; En</code> button, compact 12px rich-text suggestions directly over the target panel, automatic internal link localization (<code>our accommodations</code>), and source editor unobstructed</sub></p>
    </td>
  </tr>
</table>

<br />

#### Admin Panel &mdash; CMS &amp; Booking Management

<table>
  <tr>
    <td width="50%" valign="top">
      <img src="docs/screenshots/admin-pages.png" alt="CMS Pages management table showing published pages and language badges" width="100%" />
      <p align="center"><sub><strong>CMS Pages</strong> &mdash; Published pages overview with section/template badges, language indicators, and search</sub></p>
    </td>
    <td width="50%" valign="top">
      <img src="docs/screenshots/admin-media.png" alt="Media and Files library showing folder hierarchy and uploaded image thumbnails" width="100%" />
      <p align="center"><sub><strong>Media &amp; Files</strong> &mdash; Folder-organized library with drag-and-drop uploads, thumbnails, and active usage badges</sub></p>
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <img src="docs/screenshots/admin-cms-settings.png" alt="CMS System Settings displaying active guest languages and URL prefix options" width="100%" />
      <p align="center"><sub><strong>CMS Settings</strong> &mdash; Guest language configuration, default language selection, and URL prefix strategy</sub></p>
    </td>
    <td width="50%" valign="top">
      <img src="docs/screenshots/admin-bookings-dashboard.png" alt="Bookings Dashboard showing unit overview, active bookings, and channel sync controls" width="100%" />
      <p align="center"><sub><strong>Bookings Dashboard</strong> &mdash; KPI summary cards, rental unit overview with active seasons, and iCal sync controls</sub></p>
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <img src="docs/screenshots/admin-bookings-calendar.png" alt="Admin bookings calendar displaying July 2026 reservations across three units" width="100%" />
      <p align="center"><sub><strong>Bookings Calendar</strong> &mdash; July 2026 multi-unit reservations with color-coded bars, turnover indicators, and filters</sub></p>
    </td>
    <td width="50%" valign="top">
      <img src="docs/screenshots/admin-prices-availability.png" alt="Prices and Availability 12-month year calendar for Strandvillan 2026" width="100%" />
      <p align="center"><sub><strong>Prices &amp; Availability</strong> &mdash; Full 12-month year calendar showing active seasons, blocked periods, and ISO week numbers</sub></p>
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <img src="docs/screenshots/admin-booking-settings.png" alt="Booking Settings showing turnover day, check-in and check-out times, and lock toggles" width="100%" />
      <p align="center"><sub><strong>Booking Settings</strong> &mdash; Weekly turnover day, check-in/out times with quick presets, and per-unit override locks</sub></p>
    </td>
    <td width="50%" valign="top">
      <img src="docs/screenshots/admin-ai-translation-settings.png" alt="AI Translation settings card showing provider, request timeout, masked API key, cached text model, and Test & Status panel" width="100%" />
      <p align="center"><sub><strong>AI Translation Settings &amp; Status</strong> &mdash; Single-provider setup, Request Timeout selector, encrypted masked API key, filtered text-only model discovery, and Test &amp; Status panel</sub></p>
    </td>
  </tr>
</table>

<p align="center"><sub>All screenshots captured at <code>1440&times;900</code> against the local <code>apps/demo</code> reference environment.</sub></p>

</details>

---

<p align="center">
  Crafted by <a href="https://github.com/tommyullberg">Tommy Ullberg</a> &middot; <a href="https://www.linkedin.com/in/tommy-ullberg/">LinkedIn</a>
</p>
