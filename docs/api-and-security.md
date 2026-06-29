# API Reference & Security Architecture

NextBooking CMS centralizes all backend HTTP routes, authentication, role-based access control (RBAC), secret encryption, and content sanitization inside `packages/cms-core/src/`. Tenant applications (`apps/demo`, `apps/lullyhill`) mount only two thin Next.js App Router route handlers:

- `/api/auth/[...nextauth]` — NextAuth v4 authentication handler (`authOptions`).
- `/api/cms/[...slug]` — Unified REST gateway delegating to `handleCmsApiRoute()`.

![Authentication, RBAC & Defense-in-Depth Security](./diagrams/security-rbac-flow.png)

## 1. Authentication & Session Architecture

- **Provider**: NextAuth v4 `CredentialsProvider` backed by Prisma (`administrator.email`, normalized to lowercase).
- **Password Hashing**: `bcryptjs` with salt cost factor `10` (`packages/cms-core/src/auth/password.ts`).
- **Session Strategy**: Signed stateless `JWT` with `maxAge: 30 * 24 * 60 * 60` (30 days), carrying `id`, `role`, `firstName`, `lastName`, `mobile`, and `locale` (supports live `locale` updates via `trigger === "update"`).
- **Admin Route Middleware**: `cmsAuthMiddleware` (`packages/cms-core/src/auth/middleware.ts`) wraps NextAuth `withAuth` and matches `/admin` and `/admin/((?!login).*)`, redirecting unauthenticated visitors to `/admin/login`.
- **Environment Secrets**: Uses `NEXTAUTH_SECRET` for JWT signing and `CMS_ENCRYPTION_KEY` (falling back to `NEXTAUTH_SECRET`) for secret encryption. In production, always supply dedicated cryptographically random secrets and disable development fallbacks.

## 2. Role-Based Access Control (RBAC)

Three administrator roles are defined in Prisma (`AdminRole`), plus anonymous public visitors:

| Role | Scope & Capabilities | Explicit Restrictions |
| --- | --- | --- |
| **Public Visitor** | Reads published pages within schedule windows, submits booking requests, searches availability, exports public `.ics` feeds, and receives safe non-secret site metadata. | Never receives draft pages, inactive locale translations, admin APIs, or stored API keys. |
| **EDITOR** | Inline text/image/gallery editing, pages, sections, navigation menus, media library, single & batch AI translation (`/translate`, `/translate/batch`), full `pageLinkMap` (including drafts), and booking discrepancy review. | Blocked (`HTTP 403`) from `/ai/settings`, `/ai/test`, `/ai/models`, `/ai/logs`, and administrator management actions (`getValidatedSession()`). |
| **ADMIN** | Everything `EDITOR` can do, plus AI provider & API key configuration, model discovery/refresh, AI activity logs, CMS/booking settings, rental objects/pricing/landlords, and creating/editing `ADMIN` accounts. | Cannot modify or delete the locked `SUPERADMIN` account. |
| **SUPERADMIN** | Full platform authority. Always sorted first in the administrator directory and provisioned idempotently via `SUPERADMIN_EMAIL` / `SUPERADMIN_PASSWORD` environment variables. | Account is locked against modification/deletion via `updateAdministratorAction()`. |

### Server & API Guard Helpers

- `verifyAdminAuth(req)`: Validates the NextAuth JWT via `getToken()` and accepts `SUPERADMIN`, `ADMIN`, or `EDITOR`. Returns `HTTP 401` if no valid token is present or `HTTP 403` for invalid roles.
- `requireStrictAdminAuth(req)`: Builds on `verifyAdminAuth()` and additionally requires `isAdminRole(auth.role)` (`SUPERADMIN` or `ADMIN`), returning `HTTP 403` to `EDITOR` users.
- `getValidatedSession()`: Server Action guard inside `packages/cms-core/src/actions/administrators.ts` using `getServerSession(authOptions)` to reject unauthenticated calls and `EDITOR` accounts before mutating administrator records.

## 3. Defense-in-Depth Security Controls

- **AES-256-GCM Secret Storage** (`packages/cms-core/src/ai/crypto.ts`): Admin-configured AI provider API keys are encrypted at rest in PostgreSQL using versioned payloads (`v1:<iv_b64>:<authTag_b64>:<ciphertext_b64>`), a 12-byte random IV per encryption, 16-byte authentication tag, and `scryptSync` key derivation (`32` bytes). Plaintext keys are never returned to the browser; the admin UI displays only masked values (`maskApiKey()`), and public `GET /api/cms/settings` exposes only safe flags (`enabled`, `provider`, `model`, `variantCount`, `configured`).
- **Zero `dangerouslySetInnerHTML`** (`packages/cms-core/src/components/rich-text/`): All rich text output passes through `isomorphic-dompurify` with explicit tag/attribute allowlists (`ALLOWED_RICH_TEXT_TAGS`, `ALLOWED_RICH_TEXT_ATTR`, `ALLOW_DATA_ATTR: false` except CMS link attributes) and is rendered into React elements via `html-react-parser`. Heading `<h1>` tags, scripts, iframes, objects, and inline style attributes are stripped.
- **Fail-Closed Smart Links**: Internal CMS links (`data-cms-link-type="page"` / `data-page-id`) ignore stored `href` values during public rendering and resolve strictly via server-filtered `pageLinkMap` (`isPageVisibleToVisitor()`). Deleted, unpublished, or missing-locale links degrade safely to a non-clickable `<span>`. External links pass through `isSafeUrl()` (blocking `javascript:`, `vbscript:`, `data:`, `file:`, and protocol-relative `//` URLs) and enforce `target="_blank" rel="noopener noreferrer"`.
- **Fail-Closed Default Language**: `POST /api/cms/fields/text` ignores any client-supplied `defaultLanguage`, reads the authoritative value from `getCmsSettingsAction()`, validates it against `AVAILABLE_LANGUAGES`, and fails closed with `HTTP 503` if configuration is missing or unavailable.
- **Strict Input Validation & Bounds**: Translation handlers enforce locale allowlists, `fieldContext` allowlists, `<= 20,000` characters per single request, `<= 40` items / `<= 25,000` total characters per batch request, `<= 500` characters for `contextHint`, and a bounded `150`-entry AI activity log.
- **Browser Auto-Translation Protection**: `PublicLanguageSwitcher` applies `translate="no"` and `notranslate` so browser extensions do not corrupt language codes.
- **Automated Security Testing**: Guard behavior, link sanitization, fail-closed `defaultLanguage`, RBAC restrictions, and AI crypto/validation paths are covered by the unit test suite (`263` tests across `62` suites).

## 4. Unified CMS API Reference

![Unified CMS API Architecture](./diagrams/api-architecture.png)

All routes below live under `/api/cms/` and are dispatched by `handleCmsApiRoute()` in `packages/cms-core/src/server/api-handlers.ts`. Responses for mutable/admin data include `NO_CACHE_HEADERS`.

Access legend:
- **Public**: Intentionally accessible to anonymous visitors.
- **Editor+**: Enforced at route level by `verifyAdminAuth(req)`.
- **Admin+**: Enforced at route level by `requireStrictAdminAuth(req)` (or Server Action RBAC for `/administrators`).
- **Session**: Uses NextAuth session context (`getServerSession` / `next-auth` route).
- **App/Admin**: Internal admin panel route (scheduled for explicit route-level `verifyAdminAuth` hardening in the upcoming security pass).

### Content & Inline Editing

| Method | Endpoint | Access | Notes |
| --- | --- | --- | --- |
| `POST` | `/api/cms/fields/text` | Editor+ | Server-authoritative `defaultLanguage`; fails closed with `HTTP 503`. |
| `POST` / `DELETE` | `/api/cms/fields/image` | App/Admin | Updates or clears an image field and revalidates Next.js caches. |
| `POST` | `/api/cms/fields/gallery` | App/Admin | Saves gallery image order and localized captions. |
| `GET` | `/api/cms/pages/links` | Editor+ | Returns full `pageLinkMap` (including drafts) for Smart Link modal. |
| `GET` / `POST` / `DELETE` | `/api/cms/pages`, `/api/cms/pages/:id` | App/Admin | Page CRUD, translations, slug modes, and publishing metadata. |
| `POST` / `DELETE` | `/api/cms/sections`, `/api/cms/sections/reorder` | App/Admin | Section CRUD and drag-and-drop ordering. |
| `POST` | `/api/cms/navigation-menus/item`, `/reorder` | App/Admin | Navigation menu items and ordering. |
| `GET` / `POST` / `DELETE` | `/api/cms/media`, `/media/folders`, `/media/:id/move` | App/Admin | Folder-organized media library management. |
| `POST` | `/api/cms/upload` | App/Admin | Multipart file upload via active storage adapter (Local FS / S3). |

### AI Integration

| Method | Endpoint | Access | Notes |
| --- | --- | --- | --- |
| `POST` | `/api/cms/translate` | Editor+ | Single-field AI translation (`<= 20,000` chars) with `fieldContext`, `contextHint`, and link localization. |
| `POST` | `/api/cms/translate/batch` | Editor+ | Single upstream call for up to `40` items / `25,000` total chars (or batched per locale on DeepL). |
| `GET` / `POST` | `/api/cms/ai/settings` | Admin+ | Reads/saves provider, model, timeout, variant count, and AES-256-GCM encrypted API key. |
| `GET` / `POST` | `/api/cms/ai/models` | Admin+ | Cached text-only model discovery (`GET`) and manual refresh (`POST`). |
| `POST` | `/api/cms/ai/test` | Admin+ | Runs provider connection test with configurable timeout and logs outcome. |
| `GET` / `DELETE` | `/api/cms/ai/logs` | Admin+ | Returns or clears the bounded `150`-entry AI activity log. |

### Booking & Availability

| Method | Endpoint | Access | Notes |
| --- | --- | --- | --- |
| `GET` | `/api/cms/bookings/search` | Public | Multi-unit availability search (`startDate`, `endDate`, `guests`, `pets`, `flexDays`, `objectId`). |
| `POST` | `/api/cms/bookings/request` | Public | Submits a visitor booking request. |
| `GET` / `POST` | `/api/cms/bookings`, `/api/cms/bookings/:id` | App/Admin | Lists, creates, and updates bookings. |
| `GET` / `POST` / `DELETE` | `/api/cms/booking-objects`, `/reorder` | App/Admin | Rental unit management and ordering. |
| `GET` / `POST` / `DELETE` | `/api/cms/price-periods`, `/missing-weeks`, `/blocked` | App/Admin | Seasonal pricing matrices and blocked date ranges. |
| `GET` / `POST` / `DELETE` | `/api/cms/optionals`, `/amenities`, `/reorder` | App/Admin | Add-ons and property amenities. |
| `GET` / `POST` / `DELETE` | `/api/cms/landlords`, `/categories` | App/Admin | Landlord directory and category metadata. |

### iCal Sync & Discrepancy Monitoring

| Method | Endpoint | Access | Notes |
| --- | --- | --- | --- |
| `GET` | `/api/cms/ical/export?objectId=...` | Public | Exports RFC 5545 `.ics` calendar feed (`text/calendar`). |
| `GET` / `POST` | `/api/cms/ical/sync`, `/api/cms/ical/sync-all` | App/Admin | Imports external one-way OTA iCal feeds (`?force=true` bypasses TTL). |
| `GET` / `POST` / `DELETE` | `/api/cms/bookings/discrepancies`, `/acknowledge` | Editor+ | Inspects, acknowledges, or clears detected calendar sync conflicts. |

### Auth, Settings & System

| Method | Endpoint | Access | Notes |
| --- | --- | --- | --- |
| `GET` / `POST` | `/api/auth/[...nextauth]` | Session | NextAuth v4 login, logout, session, and CSRF endpoints. |
| `GET` / `POST` | `/api/cms/settings` | Public read / App/Admin write | `GET` exposes non-secret site metadata (`activeLanguages`, `titleSuffix`, safe AI flags). |
| `GET` / `POST` / `DELETE` | `/api/cms/administrators`, `/:id` | Admin+ (Action RBAC) | Managed via `getValidatedSession()`; `EDITOR` rejected, `SUPERADMIN` locked. |
| `GET` / `POST` | `/api/cms/administrators/locale`, `/preferences` | Session | Per-administrator UI language and layout preferences. |
| `POST` | `/api/cms/mail-templates` | App/Admin | Transactional email template updates. |
| `GET` | `/api/cms/admin-init` | App/Admin | Hydrates initial admin dashboard state. |
| `GET` | `/api/cms/assets/nextbooking-logo-*.png` | Public | Serves CMS brand logo assets. |

## 5. Planned Security Hardening

As part of the upcoming production readiness track:
- Extend explicit route-level `verifyAdminAuth()` / `requireStrictAdminAuth()` checks to all remaining legacy CMS, media, and booking mutation handlers (currently gated primarily by `/admin` middleware and UI flows).
- Add rate limiting on `/api/auth/[...nextauth]`, `/api/cms/bookings/request`, and `/api/cms/translate*`.
- Require explicit `NEXTAUTH_SECRET` and `CMS_ENCRYPTION_KEY` in production builds (removing development fallbacks when `NODE_ENV === "production"`).
- Gate or remove development fallback credentials from `auth-options.ts` in production environments.
