import { NextRequest, NextResponse } from "next/server";
import { revalidatePath } from "next/cache";

const NO_CACHE_HEADERS = {
  "Cache-Control": "no-store, no-cache, must-revalidate, proxy-revalidate, max-age=0",
  Pragma: "no-cache",
  Expires: "0",
};

function revalidateBookingCaches() {
  try {
    revalidatePath("/admin");
    revalidatePath("/admin", "layout");
    revalidatePath("/");
    revalidatePath("/", "layout");
  } catch {
    // Non-fatal if invoked outside Next.js request boundary
  }
}
import {
  saveTextFieldAction,
  saveImageFieldAction,
  deleteImageFieldAction,
  saveGalleryFieldAction,
} from "@cms/actions/fields";
import {
  getMediaFilesAction,
  getMediaFoldersAction,
  createMediaFolderAction,
  deleteMediaFolderAction,
  uploadMediaAction,
  moveMediaFileAction,
  deleteMediaAction,
} from "@cms/actions/media";
import {
  DEFAULT_AI_REQUEST_TIMEOUT_MS,
  MAX_BATCH_TOTAL_CHARS,
  MAX_BATCH_TRANSLATION_ITEMS,
  MAX_CONTEXT_HINT_LENGTH,
  appendAiTranslationLog,
  clearAiTranslationLogs,
  getAiProviderModels,
  getAiTranslationAdminSettings,
  getAiTranslationLogs,
  isTranslationFieldContext,
  isValidAiProvider,
  localizeInternalLinksInHtml,
  resolveAiTranslationRuntimeConfig,
  resolveTimeoutMs,
  saveAiTranslationSettings,
  translateBatch,
  translateText,
} from "@cms/ai";
import type {
  AiTranslationProvider,
  BatchTranslationItem,
  TranslationFieldContext,
  TranslationFormat,
} from "@cms/ai";
import {
  getPageByIdAction,
  savePageAction,
  deletePageAction,
  loadAdminInitialData,
  getPageLinkMapAction,
} from "@cms/actions/pages";
import {
  saveSectionAction,
  deleteSectionAction,
  reorderSectionsAction,
  updateNavigationMenuItemAction,
  reorderNavigationMenuItemsAction,
} from "@cms/actions/sections";
import {
  getCategoryTypesAction,
  saveCategoryTypeAction,
  deleteCategoryTypeAction,
  reorderCategoryTypesAction,
  saveCategoryAction,
  deleteCategoryAction,
  reorderCategoriesAction,
} from "@cms/actions/categories";
import {
  getAdministratorsAction,
  createAdministratorAction,
  updateAdministratorAction,
  deleteAdministratorAction,
  updateCurrentAdminLocaleAction,
  getCurrentAdminLocaleAction,
  getCurrentAdminPreferencesAction,
  updateCurrentAdminPreferencesAction,
} from "@cms/actions/administrators";
import {
  getLandlordsAction,
  createLandlordAction,
  updateLandlordAction,
  deleteLandlordAction,
} from "@cms/actions/landlords";
import {
  getBookingObjectsAction,
  createBookingObjectAction,
  updateBookingObjectAction,
  deleteBookingObjectAction,
  reorderBookingObjectsAction,
} from "@cms/actions/booking-objects";
import {
  getBookingOptionalsAction,
  createBookingOptionalAction,
  updateBookingOptionalAction,
  deleteBookingOptionalAction,
  reorderBookingOptionalsAction,
} from "@cms/actions/optionals";
import {
  getAmenitiesAction,
  createAmenityAction,
  updateAmenityAction,
  deleteAmenityAction,
  reorderAmenitiesAction,
} from "@cms/actions/amenities";
import {
  getPricePeriodsAction,
  createPricePeriodAction,
  updatePricePeriodAction,
  deletePricePeriodAction,
  getMissingWeeksAction,
  getBlockedPeriodsAction,
  createBlockedPeriodAction,
  deleteBlockedPeriodAction,
} from "@cms/actions/price-periods";
import {
  getCmsSettingsAction,
  saveCmsSettingsAction,
} from "@cms/actions/settings";
import {
  AVAILABLE_LANGUAGES,
} from "@cms/constants/languages";
import { saveMailTemplateAction } from "@cms/mail";
import { syncICalBackgroundJob, syncAllBookingObjects } from "@cms/ical";
import { generateICalFeed } from "@cms/ical/generator";
import {
  getBookingsAction,
  searchAvailabilityAction,
  createBookingRequestAction,
  updateBookingAction,
} from "@cms/actions/bookings";
import {
  getBookingDiscrepanciesAction,
  acknowledgeBookingDiscrepancyAction,
  clearBookingDiscrepanciesAction,
} from "@cms/logging/discrepancies";
import { getToken } from "next-auth/jwt";
import { prisma } from "@cms/db";

export async function verifyAdminAuth(
  req: NextRequest
): Promise<{
  authorized: boolean;
  identity?: string;
  role?: string;
  status?: 401 | 403;
}> {
  try {
    const token = await getToken({
      req,
      secret: process.env.NEXTAUTH_SECRET || "development-secret-change-in-production",
    });
    if (!token) {
      return { authorized: false, status: 401 };
    }
    const role = typeof (token as { role?: unknown }).role === "string"
      ? (token as { role: string }).role
      : undefined;
    if (!role || !["SUPERADMIN", "ADMIN", "EDITOR"].includes(role)) {
      return { authorized: false, status: 403 };
    }
    const identity = token.email || (token as any).name || (token as any).id || "admin";
    return { authorized: true, identity, role };
  } catch {
    return { authorized: false, status: 401 };
  }
}

export function isAdminRole(role?: string): boolean {
  return role === "SUPERADMIN" || role === "ADMIN";
}

export async function handleSaveTextField(req: NextRequest) {
  try {
    const auth = await verifyAdminAuth(req);
    if (!auth.authorized) {
      return NextResponse.json(
        { error: auth.status === 403 ? "Forbidden" : "Unauthorized" },
        { status: auth.status || 401 }
      );
    }
    const body = await req.json();

    // Authoritative server-side resolution of defaultLanguage from CMS settings.
    // Overrides and ignores any client-supplied defaultLanguage to prevent forged requests.
    // Fails closed with HTTP 503 if settings cannot be loaded or defaultLanguage is invalid or missing.
    let settings: any;
    try {
      settings = await getCmsSettingsAction();
    } catch {
      return NextResponse.json(
        { success: false, error: "Authoritative CMS configuration is unavailable" },
        { status: 503 }
      );
    }

    const rawDefaultLanguage = settings?.defaultLanguage;
    const isSupported =
      typeof rawDefaultLanguage === "string" &&
      AVAILABLE_LANGUAGES.some(
        (l) => l.locale === rawDefaultLanguage.trim().toLowerCase()
      );

    if (!isSupported) {
      return NextResponse.json(
        {
          success: false,
          error: "Authoritative site default language is invalid or missing",
        },
        { status: 503 }
      );
    }

    const trustedDefaultLanguage = rawDefaultLanguage.trim().toLowerCase();

    const result = await saveTextFieldAction({
      ...body,
      defaultLanguage: trustedDefaultLanguage,
    });
    revalidateBookingCaches();
    return NextResponse.json({ success: true, field: result });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err?.message || "Failed to save text field" },
      { status: 500 }
    );
  }
}

export async function handleSaveImageField(req: NextRequest) {
  try {
    const body = await req.json();
    const result = await saveImageFieldAction(body);
    revalidateBookingCaches();
    return NextResponse.json({ success: true, field: result });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err?.message || "Failed to save image field" },
      { status: 500 }
    );
  }
}

export async function handleDeleteImageField(req: NextRequest) {
  try {
    let pageId: any;
    let nbr: any;
    try {
      const body = await req.json();
      pageId = body?.pageId;
      nbr = body?.nbr;
    } catch {
      const url = new URL(req.url);
      pageId = url.searchParams.get("pageId");
      nbr = url.searchParams.get("nbr");
    }

    if (!pageId || nbr === undefined || nbr === null) {
      return NextResponse.json(
        { success: false, error: "Missing pageId or nbr" },
        { status: 400 }
      );
    }

    await deleteImageFieldAction({ pageId, nbr: Number(nbr) });
    revalidateBookingCaches();
    return NextResponse.json({ success: true });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err?.message || "Failed to delete image field" },
      { status: 500 }
    );
  }
}

export async function handleSaveGalleryField(req: NextRequest) {
  try {
    const body = await req.json();
    const result = await saveGalleryFieldAction(body);
    revalidateBookingCaches();
    return NextResponse.json({ success: true, gallery: result });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err?.message || "Failed to save gallery field" },
      { status: 500 }
    );
  }
}

export async function handleUploadMedia(req: NextRequest) {
  try {
    const formData = await req.formData();
    const file = formData.get("file") as File | null;

    if (!file) {
      return NextResponse.json(
        { success: false, error: "No file provided" },
        { status: 400 }
      );
    }

    const arrayBuffer = await file.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);
    const folderId = (formData.get("folderId") as string) || null;
    const result = await uploadMediaAction(buffer, file.name, file.type, folderId);

    return NextResponse.json({
      success: true,
      fileUrl: result.file_url,
      fileName: result.file_name,
      id: result.id,
      folderId: result.folder_id,
      folder: result.folder,
    });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err?.message || "Failed to upload file" },
      { status: 500 }
    );
  }
}

const MAX_TRANSLATION_TEXT_LENGTH = 20000;
const SUPPORTED_TRANSLATION_LOCALES = new Set<string>(
  AVAILABLE_LANGUAGES.map((l) => l.locale)
);

async function requireStrictAdminAuth(req: NextRequest): Promise<
  | { authorized: true; identity?: string; role: string }
  | { authorized: false; response: NextResponse }
> {
  const auth = await verifyAdminAuth(req);
  if (!auth.authorized) {
    return {
      authorized: false,
      response: NextResponse.json(
        { error: auth.status === 403 ? "Forbidden" : "Unauthorized" },
        { status: auth.status || 401, headers: NO_CACHE_HEADERS }
      ),
    };
  }
  if (!isAdminRole(auth.role)) {
    return {
      authorized: false,
      response: NextResponse.json(
        { error: "Forbidden" },
        { status: 403, headers: NO_CACHE_HEADERS }
      ),
    };
  }
  return { authorized: true, identity: auth.identity, role: auth.role! };
}

export async function handleTranslateBatch(req: NextRequest) {
  const auth = await verifyAdminAuth(req);
  if (!auth.authorized) {
    return NextResponse.json(
      {
        success: false,
        error: auth.status === 403 ? "Forbidden" : "Unauthorized",
      },
      { status: auth.status || 401, headers: NO_CACHE_HEADERS }
    );
  }

  let body: Record<string, unknown>;
  try {
    const parsed: unknown = await req.json();
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return NextResponse.json(
        { success: false, error: "Invalid request body." },
        { status: 400, headers: NO_CACHE_HEADERS }
      );
    }
    body = parsed as Record<string, unknown>;
  } catch {
    return NextResponse.json(
      { success: false, error: "Invalid JSON request body." },
      { status: 400, headers: NO_CACHE_HEADERS }
    );
  }

  const sourceLang =
    typeof body.sourceLang === "string"
      ? body.sourceLang.trim().toLowerCase()
      : "";
  if (!SUPPORTED_TRANSLATION_LOCALES.has(sourceLang)) {
    return NextResponse.json(
      { success: false, error: "Unsupported sourceLang locale." },
      { status: 400, headers: NO_CACHE_HEADERS }
    );
  }

  if (!Array.isArray(body.items) || body.items.length === 0) {
    return NextResponse.json(
      { success: false, error: "items must be a non-empty array." },
      { status: 400, headers: NO_CACHE_HEADERS }
    );
  }

  if (body.items.length > MAX_BATCH_TRANSLATION_ITEMS) {
    return NextResponse.json(
      {
        success: false,
        error: `Batch exceeds maximum of ${MAX_BATCH_TRANSLATION_ITEMS} items.`,
      },
      { status: 400, headers: NO_CACHE_HEADERS }
    );
  }

  const items: BatchTranslationItem[] = [];
  const seenIds = new Set<string>();
  const targetLangSet = new Set<string>();
  let totalChars = 0;

  for (const rawItem of body.items) {
    if (!rawItem || typeof rawItem !== "object" || Array.isArray(rawItem)) {
      return NextResponse.json(
        { success: false, error: "Each batch item must be an object." },
        { status: 400, headers: NO_CACHE_HEADERS }
      );
    }
    const rec = rawItem as Record<string, unknown>;
    const id = typeof rec.id === "string" ? rec.id.trim() : "";
    if (!id || seenIds.has(id)) {
      return NextResponse.json(
        { success: false, error: "Each batch item must have a unique non-empty id." },
        { status: 400, headers: NO_CACHE_HEADERS }
      );
    }
    seenIds.add(id);

    const text = typeof rec.text === "string" ? rec.text.trim() : "";
    if (!text || text.length > 5000) {
      return NextResponse.json(
        {
          success: false,
          error: `Batch item "${id}" must have non-empty text up to 5000 characters.`,
        },
        { status: 400, headers: NO_CACHE_HEADERS }
      );
    }
    totalChars += text.length;

    const targetLang =
      typeof rec.targetLang === "string"
        ? rec.targetLang.trim().toLowerCase()
        : "";
    if (!SUPPORTED_TRANSLATION_LOCALES.has(targetLang)) {
      return NextResponse.json(
        {
          success: false,
          error: `Batch item "${id}" has unsupported targetLang locale.`,
        },
        { status: 400, headers: NO_CACHE_HEADERS }
      );
    }
    targetLangSet.add(targetLang);

    let fieldContext: TranslationFieldContext | undefined;
    if (rec.fieldContext !== undefined) {
      if (!isTranslationFieldContext(rec.fieldContext)) {
        return NextResponse.json(
          {
            success: false,
            error: `Batch item "${id}" has invalid fieldContext.`,
          },
          { status: 400, headers: NO_CACHE_HEADERS }
        );
      }
      fieldContext = rec.fieldContext;
    }

    let contextHint: string | undefined;
    if (rec.contextHint !== undefined) {
      if (
        typeof rec.contextHint !== "string" ||
        rec.contextHint.length > MAX_CONTEXT_HINT_LENGTH
      ) {
        return NextResponse.json(
          {
            success: false,
            error: `Batch item "${id}" has invalid contextHint (max ${MAX_CONTEXT_HINT_LENGTH} chars).`,
          },
          { status: 400, headers: NO_CACHE_HEADERS }
        );
      }
      const trimmedHint = rec.contextHint.trim();
      if (trimmedHint) {
        contextHint = trimmedHint;
      }
    }

    items.push({ id, text, targetLang, fieldContext, ...(contextHint ? { contextHint } : {}) });
  }

  if (totalChars > MAX_BATCH_TOTAL_CHARS) {
    return NextResponse.json(
      {
        success: false,
        error: `Batch exceeds maximum total length of ${MAX_BATCH_TOTAL_CHARS} characters.`,
      },
      { status: 400, headers: NO_CACHE_HEADERS }
    );
  }

  try {
    const config = await resolveAiTranslationRuntimeConfig({ variantCount: 1 });
    if (!config.enabled) {
      return NextResponse.json(
        {
          success: false,
          error: "AI translation is disabled in CMS Settings.",
        },
        { status: 503, headers: NO_CACHE_HEADERS }
      );
    }
    if (!config.apiKey) {
      return NextResponse.json(
        {
          success: false,
          error:
            "No API key configured for the selected AI translation provider.",
        },
        { status: 503, headers: NO_CACHE_HEADERS }
      );
    }

    const startedAt = Date.now();
    const result = await translateBatch({ sourceLang, items }, config);
    const durationMs = Date.now() - startedAt;
    const failureStatus = result.timedOut ? 504 : 502;

    await appendAiTranslationLog({
      type: "translation",
      success: result.success,
      provider: result.provider,
      model: result.model || config.model || "unknown",
      httpStatus: result.success ? 200 : failureStatus,
      durationMs,
      sourceLang,
      targetLang: Array.from(targetLangSet).join(","),
      ...(result.success
        ? {}
        : { error: result.error || "Batch translation provider error." }),
    });

    if (!result.success) {
      return NextResponse.json(
        {
          success: false,
          error: result.error || "Batch translation provider error.",
          timedOut: Boolean(result.timedOut),
        },
        { status: failureStatus, headers: NO_CACHE_HEADERS }
      );
    }

    return NextResponse.json(
      {
        success: true,
        translations: result.translations,
        provider: result.provider,
        model: result.model,
      },
      { headers: NO_CACHE_HEADERS }
    );
  } catch (err: unknown) {
    const message =
      err instanceof Error ? err.message : "Batch translation failed.";
    return NextResponse.json(
      { success: false, error: message },
      { status: 500, headers: NO_CACHE_HEADERS }
    );
  }
}

export async function handleTranslate(req: NextRequest) {
  const auth = await verifyAdminAuth(req);
  if (!auth.authorized) {
    return NextResponse.json(
      {
        success: false,
        error: auth.status === 403 ? "Forbidden" : "Unauthorized",
      },
      { status: auth.status || 401, headers: NO_CACHE_HEADERS }
    );
  }

  let body: Record<string, unknown>;
  try {
    const parsed: unknown = await req.json();
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return NextResponse.json(
        { success: false, error: "Invalid request body." },
        { status: 400, headers: NO_CACHE_HEADERS }
      );
    }
    body = parsed as Record<string, unknown>;
  } catch {
    return NextResponse.json(
      { success: false, error: "Invalid JSON request body." },
      { status: 400, headers: NO_CACHE_HEADERS }
    );
  }

  const rawText = body.text;
  if (typeof rawText !== "string" || rawText.trim().length === 0) {
    return NextResponse.json(
      { success: false, error: "Text is required and must be non-empty." },
      { status: 400, headers: NO_CACHE_HEADERS }
    );
  }
  if (rawText.length > MAX_TRANSLATION_TEXT_LENGTH) {
    return NextResponse.json(
      {
        success: false,
        error: `Text exceeds maximum allowed length of ${MAX_TRANSLATION_TEXT_LENGTH} characters.`,
      },
      { status: 400, headers: NO_CACHE_HEADERS }
    );
  }

  const sourceLang =
    typeof body.sourceLang === "string"
      ? body.sourceLang.trim().toLowerCase()
      : "";
  const targetLang =
    typeof body.targetLang === "string"
      ? body.targetLang.trim().toLowerCase()
      : "";
  if (
    !SUPPORTED_TRANSLATION_LOCALES.has(sourceLang) ||
    !SUPPORTED_TRANSLATION_LOCALES.has(targetLang)
  ) {
    return NextResponse.json(
      { success: false, error: "Unsupported sourceLang or targetLang locale." },
      { status: 400, headers: NO_CACHE_HEADERS }
    );
  }

  let format: TranslationFormat = "plain";
  if (body.format !== undefined) {
    if (body.format !== "plain" && body.format !== "richtext") {
      return NextResponse.json(
        { success: false, error: 'format must be "plain" or "richtext".' },
        { status: 400, headers: NO_CACHE_HEADERS }
      );
    }
    format = body.format;
  }

  let fieldContext: import("@cms/ai").TranslationFieldContext | undefined;
  if (body.fieldContext !== undefined) {
    if (!isTranslationFieldContext(body.fieldContext)) {
      return NextResponse.json(
        {
          success: false,
          error: "Invalid fieldContext value.",
        },
        { status: 400, headers: NO_CACHE_HEADERS }
      );
    }
    fieldContext = body.fieldContext;
  }

  if (fieldContext && fieldContext !== "general" && format === "richtext") {
    return NextResponse.json(
      {
        success: false,
        error: "richtext format is not allowed for structured plain-text fields.",
      },
      { status: 400, headers: NO_CACHE_HEADERS }
    );
  }

  let contextHint: string | undefined;
  if (body.contextHint !== undefined) {
    if (
      typeof body.contextHint !== "string" ||
      body.contextHint.length > MAX_CONTEXT_HINT_LENGTH
    ) {
      return NextResponse.json(
        {
          success: false,
          error: `contextHint must be a string up to ${MAX_CONTEXT_HINT_LENGTH} characters.`,
        },
        { status: 400, headers: NO_CACHE_HEADERS }
      );
    }
    const trimmedHint = body.contextHint.trim();
    if (trimmedHint) {
      contextHint = trimmedHint;
    }
  }

  let requestedVariantCount: 1 | 3 | undefined;
  if (body.variantCount !== undefined) {
    if (body.variantCount !== 1 && body.variantCount !== 3) {
      return NextResponse.json(
        { success: false, error: "variantCount must be 1 or 3." },
        { status: 400, headers: NO_CACHE_HEADERS }
      );
    }
    requestedVariantCount = body.variantCount;
  }

  try {
    const config = await resolveAiTranslationRuntimeConfig({
      variantCount: requestedVariantCount,
    });

    if (!config.enabled) {
      return NextResponse.json(
        {
          success: false,
          error: "AI translation is disabled in CMS Settings.",
        },
        { status: 503, headers: NO_CACHE_HEADERS }
      );
    }

    if (!config.apiKey) {
      return NextResponse.json(
        {
          success: false,
          error:
            "No API key configured for the selected AI translation provider.",
        },
        { status: 503, headers: NO_CACHE_HEADERS }
      );
    }

    const startedAt = Date.now();
    const result = await translateText(
      {
        text: rawText,
        sourceLang,
        targetLang,
        format,
        fieldContext,
        ...(contextHint ? { contextHint } : {}),
        variantCount: config.variantCount,
      },
      config
    );
    const durationMs = Date.now() - startedAt;
    const failureStatus = result.timedOut ? 504 : 502;

    await appendAiTranslationLog({
      type: "translation",
      success: result.success,
      provider: result.provider,
      model: result.model || config.model || "unknown",
      httpStatus: result.success ? 200 : failureStatus,
      durationMs,
      sourceLang,
      targetLang,
      ...(result.success ? {} : { error: result.error || "Translation provider error." }),
    });

    if (!result.success) {
      return NextResponse.json(
        {
          success: false,
          error: result.error || "Translation provider error.",
          timedOut: Boolean(result.timedOut),
        },
        { status: failureStatus, headers: NO_CACHE_HEADERS }
      );
    }

    let finalCandidates = result.candidates;
    let finalTranslatedText = result.translatedText;

    if (format === "richtext" && finalCandidates.length > 0) {
      try {
        const [pageLinkMap, cmsSettings] = await Promise.all([
          getPageLinkMapAction({ isAdmin: true }),
          getCmsSettingsAction(),
        ]);
        finalCandidates = finalCandidates.map((candidate) => ({
          ...candidate,
          text: localizeInternalLinksInHtml({
            html: candidate.text,
            sourceLang,
            targetLang,
            pageLinkMap,
            defaultLanguage: cmsSettings.defaultLanguage,
            urlPrefixMode: cmsSettings.defaultLanguageUrlPrefix,
          }),
        }));
        finalTranslatedText = finalCandidates[0]?.text ?? result.translatedText;
      } catch {
        // Non-fatal: keep sanitized translation output if link metadata lookup fails.
      }
    }

    return NextResponse.json(
      {
        success: true,
        translatedText: finalTranslatedText,
        candidates: finalCandidates,
        provider: result.provider,
        model: result.model,
      },
      { headers: NO_CACHE_HEADERS }
    );
  } catch (err: unknown) {
    const message =
      err instanceof Error ? err.message : "Translation failed.";
    return NextResponse.json(
      { success: false, error: message },
      { status: 500, headers: NO_CACHE_HEADERS }
    );
  }
}

/**
 * Universal CMS API dispatcher handler for Next.js App Router catch-all routes.
 */
export async function handleCmsApiRoute(
  req: NextRequest,
  params: { slug: string[] } | Promise<{ slug: string[] }>
) {
  const resolvedParams = await params;
  const path = resolvedParams.slug.join("/");
  const method = req.method.toUpperCase();

  if (method === "POST") {
    if (path === "media/folders") {
      try {
        const body = await req.json();
        const result = await createMediaFolderAction(
          body.name,
          body.slug,
          body.parentId || null
        );
        return NextResponse.json(result);
      } catch (err: any) {
        return NextResponse.json({ error: err?.message }, { status: 400 });
      }
    }
    if (path.startsWith("media/") && path.endsWith("/move")) {
      try {
        const mediaId = path.replace(/^media\//, "").replace(/\/move$/, "");
        const body = await req.json();
        const result = await moveMediaFileAction(mediaId, body.targetFolderId ?? null);
        revalidateBookingCaches();
        return NextResponse.json(result);
      } catch (err: any) {
        return NextResponse.json({ error: err?.message }, { status: 400 });
      }
    }
    if (path === "fields/text") {
      return handleSaveTextField(req);
    }
    if (path === "fields/image") {
      return handleSaveImageField(req);
    }
    if (path === "fields/gallery") {
      return handleSaveGalleryField(req);
    }
    if (path === "upload") {
      return handleUploadMedia(req);
    }
    if (path === "translate") {
      return handleTranslate(req);
    }
    if (path === "translate/batch") {
      return handleTranslateBatch(req);
    }
    if (path === "ai/settings") {
      const adminAuth = await requireStrictAdminAuth(req);
      if (!adminAuth.authorized) {
        return adminAuth.response;
      }
      try {
        const body = await req.json();
        const saved = await saveAiTranslationSettings(body);
        revalidateBookingCaches();
        return NextResponse.json(saved, { headers: NO_CACHE_HEADERS });
      } catch (err: unknown) {
        const message =
          err instanceof Error
            ? err.message
            : "Failed to save AI translation settings.";
        return NextResponse.json(
          { error: message },
          { status: 400, headers: NO_CACHE_HEADERS }
        );
      }
    }
    if (path === "ai/test") {
      const adminAuth = await requireStrictAdminAuth(req);
      if (!adminAuth.authorized) {
        return adminAuth.response;
      }
      try {
        const parsed: unknown = await req.json().catch(() => ({}));
        if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
          return NextResponse.json(
            { success: false, error: "Invalid request body." },
            { status: 400, headers: NO_CACHE_HEADERS }
          );
        }
        const body = parsed as Record<string, unknown>;
        let provider: AiTranslationProvider | undefined;
        if (body.provider !== undefined) {
          if (!isValidAiProvider(body.provider)) {
            return NextResponse.json(
              { success: false, error: "Unsupported AI translation provider." },
              { status: 400, headers: NO_CACHE_HEADERS }
            );
          }
          provider = body.provider;
        }
        if (body.model !== undefined && typeof body.model !== "string") {
          return NextResponse.json(
            { success: false, error: "model must be a string." },
            { status: 400, headers: NO_CACHE_HEADERS }
          );
        }
        if (body.apiKey !== undefined && typeof body.apiKey !== "string") {
          return NextResponse.json(
            { success: false, error: "apiKey must be a string." },
            { status: 400, headers: NO_CACHE_HEADERS }
          );
        }

        const config = await resolveAiTranslationRuntimeConfig({
          provider,
          model: typeof body.model === "string" ? body.model : undefined,
          apiKey:
            typeof body.apiKey === "string" && body.apiKey.trim()
              ? body.apiKey.trim()
              : undefined,
          variantCount: 1,
        });

        if (!config.apiKey) {
          return NextResponse.json(
            {
              success: false,
              error:
                "No API key configured for the selected AI translation provider.",
            },
            { status: 400, headers: NO_CACHE_HEADERS }
          );
        }

        const timeoutMs =
          typeof body.timeoutMs === "number"
            ? resolveTimeoutMs(body.timeoutMs)
            : config.requestTimeoutMs ?? DEFAULT_AI_REQUEST_TIMEOUT_MS;

        const startedAt = Date.now();
        const result = await translateText(
          {
            text: "Hello, welcome!",
            sourceLang: "en",
            targetLang: "sv",
            format: "plain",
            variantCount: 1,
          },
          {
            ...config,
            enabled: true,
            timeoutMs,
          }
        );
        const durationMs = Date.now() - startedAt;
        const failureStatus = result.timedOut ? 504 : 502;

        await appendAiTranslationLog({
          type: "test",
          success: result.success,
          provider: result.provider,
          model: result.model || config.model || "unknown",
          httpStatus: result.success ? 200 : failureStatus,
          durationMs,
          sourceLang: "en",
          targetLang: "sv",
          ...(result.success ? {} : { error: result.error || "Translation provider test failed." }),
        });

        if (!result.success) {
          return NextResponse.json(
            {
              success: false,
              error: result.error || "Translation provider test failed.",
              timedOut: Boolean(result.timedOut),
              timeoutMs,
            },
            { status: failureStatus, headers: NO_CACHE_HEADERS }
          );
        }

        return NextResponse.json(
          {
            success: true,
            provider: result.provider,
            model: result.model,
            sample: result.translatedText,
          },
          { headers: NO_CACHE_HEADERS }
        );
      } catch (err: unknown) {
        const message =
          err instanceof Error ? err.message : "AI connection test failed.";
        return NextResponse.json(
          { success: false, error: message },
          { status: 500, headers: NO_CACHE_HEADERS }
        );
      }
    }
    if (path === "ai/models") {
      const adminAuth = await requireStrictAdminAuth(req);
      if (!adminAuth.authorized) {
        return adminAuth.response;
      }
      try {
        const parsed: unknown = await req.json().catch(() => ({}));
        if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
          return NextResponse.json(
            { error: "Invalid request body." },
            { status: 400, headers: NO_CACHE_HEADERS }
          );
        }
        const body = parsed as Record<string, unknown>;
        let provider: AiTranslationProvider;
        if (body.provider !== undefined) {
          if (!isValidAiProvider(body.provider)) {
            return NextResponse.json(
              { error: "Unsupported AI translation provider." },
              { status: 400, headers: NO_CACHE_HEADERS }
            );
          }
          provider = body.provider;
        } else {
          const runtime = await resolveAiTranslationRuntimeConfig();
          provider = runtime.provider;
        }

        const overrideApiKey =
          typeof body.apiKey === "string" && body.apiKey.trim()
            ? body.apiKey.trim()
            : undefined;

        const modelsResult = await getAiProviderModels({
          provider,
          forceRefresh: Boolean(body.forceRefresh),
          overrideApiKey,
        });
        return NextResponse.json(modelsResult, { headers: NO_CACHE_HEADERS });
      } catch (err: unknown) {
        const message =
          err instanceof Error ? err.message : "Failed to fetch AI models.";
        return NextResponse.json(
          { error: message },
          { status: 500, headers: NO_CACHE_HEADERS }
        );
      }
    }
    if (path === "mail-templates") {
      const body = await req.json();
      const result = await saveMailTemplateAction(
        body.templateType,
        body.subject,
        body.body
      );
      return NextResponse.json(result);
    }
    if (path === "bookings/request") {
      try {
        const body = await req.json();
        const result = await createBookingRequestAction(body);
        revalidateBookingCaches();
        return NextResponse.json(result);
      } catch (err: any) {
        return NextResponse.json({ error: err?.message }, { status: 400 });
      }
    }
    if (path === "bookings" || path.startsWith("bookings/")) {
      try {
        const body = await req.json();
        if (body.id) {
          const updated = await updateBookingAction(body);
          revalidateBookingCaches();
          return NextResponse.json(updated);
        } else {
          const created = await createBookingRequestAction(body);
          revalidateBookingCaches();
          return NextResponse.json(created);
        }
      } catch (err: any) {
        return NextResponse.json(
          { error: err?.message || "Failed to save booking" },
          { status: 400 }
        );
      }
    }
    if (path === "pages" || path.startsWith("pages/")) {
      const body = await req.json();
      const result = await savePageAction(body);
      revalidateBookingCaches();
      return NextResponse.json(result);
    }
    if (path === "sections") {
      const body = await req.json();
      const result = await saveSectionAction(body);
      revalidateBookingCaches();
      return NextResponse.json(result);
    }
    if (path === "sections/reorder") {
      const body = await req.json();
      const result = await reorderSectionsAction(body.orderedIds || []);
      revalidateBookingCaches();
      return NextResponse.json(result);
    }
    if (path === "navigation-menus/item") {
      const body = await req.json();
      const result = await updateNavigationMenuItemAction(body);
      revalidateBookingCaches();
      return NextResponse.json(result);
    }
    if (path === "navigation-menus/reorder") {
      const body = await req.json();
      const result = await reorderNavigationMenuItemsAction(body.items || []);
      revalidateBookingCaches();
      return NextResponse.json(result);
    }
    if (path === "categories/types") {
      const body = await req.json();
      const result = await saveCategoryTypeAction(body);
      return NextResponse.json(result);
    }
    if (path === "categories/types/reorder") {
      const body = await req.json();
      const result = await reorderCategoryTypesAction(body.orderedIds || []);
      return NextResponse.json(result);
    }
    if (path === "categories/items") {
      const body = await req.json();
      const result = await saveCategoryAction(body);
      return NextResponse.json(result);
    }
    if (path === "categories/items/reorder") {
      const body = await req.json();
      const result = await reorderCategoriesAction(body.items || []);
      return NextResponse.json(result);
    }
    if (path === "administrators/locale") {
      try {
        const body = await req.json();
        const result = await updateCurrentAdminLocaleAction(body.locale);
        return NextResponse.json(result);
      } catch (err: any) {
        return NextResponse.json(
          { error: err?.message || "Failed to update administrator locale" },
          { status: 400 }
        );
      }
    }
    if (path === "administrators/preferences") {
      try {
        const body = await req.json();
        const result = await updateCurrentAdminPreferencesAction(body);
        return NextResponse.json(result);
      } catch (err: any) {
        return NextResponse.json(
          { error: err?.message || "Failed to update administrator preferences" },
          { status: 400 }
        );
      }
    }
    if (path === "administrators") {
      try {
        const body = await req.json();
        if (body.id) {
          await updateAdministratorAction(body);
        } else {
          await createAdministratorAction(body);
        }
        const admins = await getAdministratorsAction();
        return NextResponse.json(admins);
      } catch (err: any) {
        return NextResponse.json(
          { error: err?.message || "Failed to save administrator" },
          { status: 400 }
        );
      }
    }
    if (path === "landlords") {
      try {
        const body = await req.json();
        if (body.id) {
          await updateLandlordAction(body);
        } else {
          await createLandlordAction(body);
        }
        revalidateBookingCaches();
        const landlords = await getLandlordsAction();
        return NextResponse.json(landlords);
      } catch (err: any) {
        return NextResponse.json(
          { error: err?.message || "Failed to save landlord" },
          { status: 400 }
        );
      }
    }
    if (path === "booking-objects") {
      try {
        const body = await req.json();
        if (body.id) {
          await updateBookingObjectAction(body);
        } else {
          await createBookingObjectAction(body);
        }
        revalidateBookingCaches();
        const objects = await getBookingObjectsAction();
        return NextResponse.json(objects);
      } catch (err: any) {
        return NextResponse.json(
          { error: err?.message || "Failed to save booking object" },
          { status: 400 }
        );
      }
    }
    if (path === "booking-objects/reorder") {
      try {
        const body = await req.json();
        await reorderBookingObjectsAction(body.orderedIds || []);
        revalidateBookingCaches();
        const objects = await getBookingObjectsAction();
        return NextResponse.json(objects);
      } catch (err: any) {
        return NextResponse.json(
          { error: err?.message || "Failed to reorder booking objects" },
          { status: 400 }
        );
      }
    }
    if (path === "optionals/reorder") {
      try {
        const body = await req.json();
        await reorderBookingOptionalsAction(body.orderedIds || []);
        revalidateBookingCaches();
        const optionals = await getBookingOptionalsAction();
        return NextResponse.json(optionals);
      } catch (err: any) {
        return NextResponse.json(
          { error: err?.message || "Failed to reorder optionals" },
          { status: 400 }
        );
      }
    }
    if (path === "optionals") {
      try {
        const body = await req.json();
        if (body.id) {
          await updateBookingOptionalAction(body);
        } else {
          await createBookingOptionalAction(body);
        }
        revalidateBookingCaches();
        const optionals = await getBookingOptionalsAction();
        return NextResponse.json(optionals);
      } catch (err: any) {
        return NextResponse.json(
          { error: err?.message || "Failed to save optional" },
          { status: 400 }
        );
      }
    }
    if (path === "amenities") {
      try {
        const body = await req.json();
        if (body.id) {
          await updateAmenityAction(body);
        } else {
          await createAmenityAction(body);
        }
        revalidateBookingCaches();
        const amenities = await getAmenitiesAction();
        return NextResponse.json(amenities);
      } catch (err: any) {
        return NextResponse.json(
          { error: err?.message || "Failed to save amenity" },
          { status: 400 }
        );
      }
    }
    if (path === "price-periods") {
      try {
        const body = await req.json();
        if (body.id) {
          await updatePricePeriodAction(body.id, body);
        } else {
          await createPricePeriodAction(body);
        }
        revalidateBookingCaches();
        const periods = await getPricePeriodsAction({
          objectId: body.objectId,
          year: body.startYear || (body.startDate ? new Date(body.startDate).getFullYear() : undefined),
        });
        return NextResponse.json(periods);
      } catch (err: any) {
        return NextResponse.json(
          { error: err?.message || "Failed to save price period" },
          { status: 400 }
        );
      }
    }
    if (path === "price-periods/blocked") {
      try {
        const body = await req.json();
        const created = await createBlockedPeriodAction(body);
        revalidateBookingCaches();
        return NextResponse.json(created);
      } catch (err: any) {
        return NextResponse.json(
          { error: err?.message || "Failed to save blocked period" },
          { status: 400 }
        );
      }
    }
    if (path === "amenities/reorder") {
      try {
        const body = await req.json();
        await reorderAmenitiesAction(body.orderedIds || []);
        revalidateBookingCaches();
        const amenities = await getAmenitiesAction();
        return NextResponse.json(amenities);
      } catch (err: any) {
        return NextResponse.json(
          { error: err?.message || "Failed to reorder amenities" },
          { status: 400 }
        );
      }
    }
    if (path === "bookings/discrepancies/acknowledge" || path === "bookings/discrepancies") {
      const auth = await verifyAdminAuth(req);
      if (!auth.authorized) {
        return NextResponse.json(
          { error: auth.status === 403 ? "Forbidden" : "Unauthorized" },
          { status: auth.status || 401 }
        );
      }
      try {
        const body = await req.json().catch(() => ({}));
        const result = await acknowledgeBookingDiscrepancyAction({
          id: body.id,
          acknowledged: body.acknowledged !== false,
          adminEmail: auth.identity,
        });
        return NextResponse.json(result);
      } catch (err: any) {
        return NextResponse.json({ error: err?.message }, { status: 500 });
      }
    }
    if (path === "settings") {
      const body = await req.json();
      const result = await saveCmsSettingsAction(body);
      revalidateBookingCaches();
      return NextResponse.json(result);
    }
    if (path === "ical/sync" || path === "ical/sync-all") {
      try {
        let force = true;
        try {
          const body = await req.json();
          if (body && typeof body.force === "boolean") force = body.force;
        } catch {}
        const results = await syncAllBookingObjects({ force });
        revalidateBookingCaches();
        return NextResponse.json(results, { headers: NO_CACHE_HEADERS });
      } catch (err: any) {
        return NextResponse.json({ error: err?.message }, { status: 500 });
      }
    }
  }

  if (method === "GET") {
    if (
      path === "assets/nextbooking-logo-dark.png" ||
      path === "assets/nextbooking-logo-light.png"
    ) {
      const fs = await import("fs/promises");
      const nodePath = await import("path");
      const fileName = path.replace(/^assets\//, "");
      const candidates = [
        nodePath.resolve(
          process.cwd(),
          "packages/cms-core/src/assets/branding",
          fileName
        ),
        nodePath.resolve(
          process.cwd(),
          "../../packages/cms-core/src/assets/branding",
          fileName
        ),
        nodePath.resolve(
          process.cwd(),
          "../packages/cms-core/src/assets/branding",
          fileName
        ),
      ];

      for (const candidate of candidates) {
        try {
          const buffer = await fs.readFile(candidate);
          return new NextResponse(new Uint8Array(buffer), {
            status: 200,
            headers: {
              "Content-Type": "image/png",
              "Cache-Control": "public, max-age=86400",
            },
          });
        } catch {
          // Try next candidate path
        }
      }

      return NextResponse.json(
        { error: "Logo asset not found" },
        { status: 404 }
      );
    }
    if (path === "optionals") {
      const objectId = req.nextUrl.searchParams.get("objectId") || undefined;
      const optionals = await getBookingOptionalsAction(objectId);
      return NextResponse.json(optionals, { headers: NO_CACHE_HEADERS });
    }
    if (path === "booking-objects") {
      const objects = await getBookingObjectsAction();
      return NextResponse.json(objects, { headers: NO_CACHE_HEADERS });
    }
    if (path === "landlords") {
      const landlords = await getLandlordsAction();
      return NextResponse.json(landlords, { headers: NO_CACHE_HEADERS });
    }
    if (path === "administrators/locale") {
      const locale = await getCurrentAdminLocaleAction();
      return NextResponse.json({ locale }, { headers: NO_CACHE_HEADERS });
    }
    if (path === "administrators/preferences") {
      try {
        const result = await getCurrentAdminPreferencesAction();
        return NextResponse.json(result, { headers: NO_CACHE_HEADERS });
      } catch (err: any) {
        return NextResponse.json(
          { error: err?.message || "Failed to fetch administrator preferences" },
          { status: 400, headers: NO_CACHE_HEADERS }
        );
      }
    }
    if (path === "pages/links") {
      const auth = await verifyAdminAuth(req);
      if (!auth.authorized) {
        return NextResponse.json(
          { error: auth.status === 403 ? "Forbidden" : "Unauthorized" },
          { status: auth.status || 401, headers: NO_CACHE_HEADERS }
        );
      }
      try {
        const map = await getPageLinkMapAction({ isAdmin: true });
        return NextResponse.json(map, { headers: NO_CACHE_HEADERS });
      } catch (err: any) {
        return NextResponse.json(
          { error: err?.message || "Failed to fetch page links" },
          { status: 500, headers: NO_CACHE_HEADERS }
        );
      }
    }
    if (path === "administrators") {
      const admins = await getAdministratorsAction();
      return NextResponse.json(admins, { headers: NO_CACHE_HEADERS });
    }
    if (path === "categories") {
      const types = await getCategoryTypesAction();
      return NextResponse.json(types, { headers: NO_CACHE_HEADERS });
    }
    if (path === "amenities") {
      const amenities = await getAmenitiesAction();
      return NextResponse.json(amenities, { headers: NO_CACHE_HEADERS });
    }
    if (path === "price-periods") {
      try {
        const objectId = req.nextUrl.searchParams.get("objectId") || undefined;
        const yearParam = req.nextUrl.searchParams.get("year");
        const year = yearParam ? parseInt(yearParam, 10) : undefined;
        const periods = await getPricePeriodsAction({ objectId, year });
        return NextResponse.json(periods, { headers: NO_CACHE_HEADERS });
      } catch (err: any) {
        return NextResponse.json({ error: err?.message }, { status: 500 });
      }
    }
    if (path === "price-periods/missing-weeks") {
      try {
        const objectId = req.nextUrl.searchParams.get("objectId") || "";
        const year = parseInt(req.nextUrl.searchParams.get("year") || String(new Date().getFullYear()), 10);
        const missing = await getMissingWeeksAction(objectId, year);
        return NextResponse.json(missing, { headers: NO_CACHE_HEADERS });
      } catch (err: any) {
        return NextResponse.json({ error: err?.message }, { status: 500 });
      }
    }
    if (path === "price-periods/blocked") {
      try {
        const objectId = req.nextUrl.searchParams.get("objectId") || "";
        const yearParam = req.nextUrl.searchParams.get("year");
        const year = yearParam ? parseInt(yearParam, 10) : undefined;
        const blocked = await getBlockedPeriodsAction(objectId, year);
        return NextResponse.json(blocked, { headers: NO_CACHE_HEADERS });
      } catch (err: any) {
        return NextResponse.json({ error: err?.message }, { status: 500 });
      }
    }
    if (path === "settings") {
      const settings = await getCmsSettingsAction();
      return NextResponse.json(settings, { headers: NO_CACHE_HEADERS });
    }
    if (path === "ai/settings") {
      const adminAuth = await requireStrictAdminAuth(req);
      if (!adminAuth.authorized) {
        return adminAuth.response;
      }
      try {
        const settings = await getAiTranslationAdminSettings();
        return NextResponse.json(settings, { headers: NO_CACHE_HEADERS });
      } catch (err: unknown) {
        const message =
          err instanceof Error
            ? err.message
            : "Failed to load AI translation settings.";
        return NextResponse.json(
          { error: message },
          { status: 500, headers: NO_CACHE_HEADERS }
        );
      }
    }
    if (path === "ai/logs") {
      const adminAuth = await requireStrictAdminAuth(req);
      if (!adminAuth.authorized) {
        return adminAuth.response;
      }
      try {
        const limitParam = req.nextUrl.searchParams.get("limit");
        const parsedLimit = limitParam ? parseInt(limitParam, 10) : undefined;
        const settings = await getAiTranslationAdminSettings();
        const result = await getAiTranslationLogs({
          limit:
            parsedLimit && Number.isFinite(parsedLimit) && parsedLimit > 0
              ? parsedLimit
              : undefined,
          activeProvider: settings.provider,
          activeModel: settings.model,
        });
        return NextResponse.json(result, { headers: NO_CACHE_HEADERS });
      } catch (err: unknown) {
        const message =
          err instanceof Error
            ? err.message
            : "Failed to load AI translation logs.";
        return NextResponse.json(
          { error: message },
          { status: 500, headers: NO_CACHE_HEADERS }
        );
      }
    }
    if (path === "ai/models") {
      const adminAuth = await requireStrictAdminAuth(req);
      if (!adminAuth.authorized) {
        return adminAuth.response;
      }
      try {
        const rawProvider = req.nextUrl.searchParams.get("provider");
        let provider: AiTranslationProvider;
        if (rawProvider !== null && rawProvider.trim() !== "") {
          const normalized = rawProvider.trim().toLowerCase();
          if (!isValidAiProvider(normalized)) {
            return NextResponse.json(
              { error: "Unsupported AI translation provider." },
              { status: 400, headers: NO_CACHE_HEADERS }
            );
          }
          provider = normalized;
        } else {
          const runtime = await resolveAiTranslationRuntimeConfig();
          provider = runtime.provider;
        }
        const forceRefresh =
          req.nextUrl.searchParams.get("refresh") === "true";
        const modelsResult = await getAiProviderModels({
          provider,
          forceRefresh,
        });
        return NextResponse.json(modelsResult, { headers: NO_CACHE_HEADERS });
      } catch (err: unknown) {
        const message =
          err instanceof Error ? err.message : "Failed to fetch AI models.";
        return NextResponse.json(
          { error: message },
          { status: 500, headers: NO_CACHE_HEADERS }
        );
      }
    }
    if (path === "media/folders") {
      try {
        const folders = await getMediaFoldersAction();
        return NextResponse.json(folders, { headers: NO_CACHE_HEADERS });
      } catch (err: any) {
        return NextResponse.json({ error: err?.message }, { status: 500 });
      }
    }
    if (path === "media") {
      try {
        const folderIdParam = req.nextUrl.searchParams.get("folderId");
        const folderId = folderIdParam === "root" ? null : folderIdParam || undefined;
        const media = await getMediaFilesAction(folderId);
        return NextResponse.json(media, { headers: NO_CACHE_HEADERS });
      } catch (err: any) {
        return NextResponse.json({ error: err?.message }, { status: 500 });
      }
    }
    if (path === "admin-init") {
      try {
        const data = await loadAdminInitialData();
        return NextResponse.json(data, { headers: NO_CACHE_HEADERS });
      } catch (err: any) {
        return NextResponse.json({ error: err?.message }, { status: 500 });
      }
    }

    if (path === "bookings") {
      try {
        const objectId = req.nextUrl.searchParams.get("objectId") || undefined;
        const bookings = await getBookingsAction({ objectId });
        return NextResponse.json(bookings, { headers: NO_CACHE_HEADERS });
      } catch (err: any) {
        return NextResponse.json({ error: err?.message }, { status: 500 });
      }
    }

    if (path === "bookings/search") {
      try {
        const startDate = req.nextUrl.searchParams.get("startDate") || "";
        const endDate = req.nextUrl.searchParams.get("endDate") || "";
        const guests = Number(req.nextUrl.searchParams.get("guests") || "1");
        const pets = Number(req.nextUrl.searchParams.get("pets") || "0");
        const flexDays = Number(req.nextUrl.searchParams.get("flexDays") || "0");
        const objectId = req.nextUrl.searchParams.get("objectId") || undefined;

        const result = await searchAvailabilityAction({
          startDate,
          endDate,
          guests,
          pets,
          flexDays,
          objectId,
        });
        return NextResponse.json(result);
      } catch (err: any) {
        return NextResponse.json({ error: err?.message }, { status: 500 });
      }
    }

    if (path === "bookings/discrepancies") {
      const auth = await verifyAdminAuth(req);
      if (!auth.authorized) {
        return NextResponse.json(
          { error: auth.status === 403 ? "Forbidden" : "Unauthorized" },
          { status: auth.status || 401 }
        );
      }
      try {
        const discrepancies = await getBookingDiscrepanciesAction();
        return NextResponse.json(discrepancies, { headers: NO_CACHE_HEADERS });
      } catch (err: any) {
        return NextResponse.json({ error: err?.message }, { status: 500 });
      }
    }

    if (path === "ical/sync" || path === "ical/sync-all") {
      try {
        const force = req.nextUrl.searchParams.get("force") === "true";
        const results = await syncAllBookingObjects({ force });
        return NextResponse.json(results, { headers: NO_CACHE_HEADERS });
      } catch (err: any) {
        return NextResponse.json(
          { error: err?.message },
          { status: 500, headers: NO_CACHE_HEADERS }
        );
      }
    }

    if (path === "ical/export") {
      try {
        const objectId = req.nextUrl.searchParams.get("objectId");
        const bookings = await prisma.booking.findMany({
          where: objectId ? { object_id: objectId } : {},
        });
        const ics = generateICalFeed(
          bookings.map((b) => ({
            id: b.id,
            startDate: b.start_date,
            endDate: b.end_date,
            status: b.status,
            customerName: b.customer_name,
          }))
        );
        return new NextResponse(ics, {
          headers: {
            "Content-Type": "text/calendar; charset=utf-8",
            "Content-Disposition": 'attachment; filename="calendar.ics"',
          },
        });
      } catch (err: any) {
        return NextResponse.json(
          { success: false, error: err?.message },
          { status: 500 }
        );
      }
    }

    if (path.startsWith("pages/")) {
      const pageId = path.replace("pages/", "");
      const page = await getPageByIdAction(pageId);
      if (!page) {
        return NextResponse.json({ error: "Page not found" }, { status: 404 });
      }
      return NextResponse.json(page);
    }
  }

  if (method === "DELETE") {
    if (path === "ai/logs") {
      const adminAuth = await requireStrictAdminAuth(req);
      if (!adminAuth.authorized) {
        return adminAuth.response;
      }
      try {
        await clearAiTranslationLogs();
        return NextResponse.json(
          { success: true },
          { headers: NO_CACHE_HEADERS }
        );
      } catch (err: unknown) {
        const message =
          err instanceof Error
            ? err.message
            : "Failed to clear AI translation logs.";
        return NextResponse.json(
          { error: message },
          { status: 500, headers: NO_CACHE_HEADERS }
        );
      }
    }
    if (path === "fields/image" || path.startsWith("fields/image/")) {
      return handleDeleteImageField(req);
    }

    if (path.startsWith("pages/")) {
      const pageId = path.replace("pages/", "");
      await deletePageAction(pageId);
      revalidateBookingCaches();
      return NextResponse.json({ success: true });
    }

    if (path.startsWith("sections/")) {
      const secId = path.replace("sections/", "");
      await deleteSectionAction(secId);
      revalidateBookingCaches();
      return NextResponse.json({ success: true });
    }

    if (path.startsWith("categories/types/")) {
      const typeId = path.replace("categories/types/", "");
      const updated = await deleteCategoryTypeAction(typeId);
      return NextResponse.json(updated);
    }

    if (path.startsWith("categories/items/")) {
      const itemId = path.replace("categories/items/", "");
      const updated = await deleteCategoryAction(itemId);
      return NextResponse.json(updated);
    }

    if (path.startsWith("administrators/")) {
      try {
        const adminId = path.replace("administrators/", "");
        await deleteAdministratorAction(adminId);
        const admins = await getAdministratorsAction();
        return NextResponse.json(admins);
      } catch (err: any) {
        return NextResponse.json(
          { error: err?.message || "Failed to delete administrator" },
          { status: 400 }
        );
      }
    }

    if (path.startsWith("landlords/")) {
      try {
        const landlordId = path.replace("landlords/", "");
        await deleteLandlordAction(landlordId);
        const landlords = await getLandlordsAction();
        return NextResponse.json(landlords);
      } catch (err: any) {
        return NextResponse.json(
          { error: err?.message || "Failed to delete landlord" },
          { status: 400 }
        );
      }
    }

    if (path.startsWith("booking-objects/")) {
      try {
        const objId = path.replace("booking-objects/", "");
        await deleteBookingObjectAction(objId);
        revalidateBookingCaches();
        const objects = await getBookingObjectsAction();
        return NextResponse.json(objects);
      } catch (err: any) {
        return NextResponse.json(
          { error: err?.message || "Failed to delete booking object" },
          { status: 400 }
        );
      }
    }

    if (path.startsWith("optionals/")) {
      try {
        const optId = path.replace("optionals/", "");
        await deleteBookingOptionalAction(optId);
        revalidateBookingCaches();
        const optionals = await getBookingOptionalsAction();
        return NextResponse.json(optionals);
      } catch (err: any) {
        return NextResponse.json(
          { error: err?.message || "Failed to delete optional" },
          { status: 400 }
        );
      }
    }

    if (path.startsWith("amenities/")) {
      try {
        const amenityId = path.replace("amenities/", "");
        await deleteAmenityAction(amenityId);
        revalidateBookingCaches();
        const amenities = await getAmenitiesAction();
        return NextResponse.json(amenities);
      } catch (err: any) {
        return NextResponse.json(
          { error: err?.message || "Failed to delete amenity" },
          { status: 400 }
        );
      }
    }

    if (path.startsWith("price-periods/blocked/")) {
      try {
        const blockId = path.replace("price-periods/blocked/", "");
        await deleteBlockedPeriodAction(blockId);
        revalidateBookingCaches();
        return NextResponse.json({ success: true });
      } catch (err: any) {
        return NextResponse.json(
          { error: err?.message || "Failed to delete blocked period" },
          { status: 400 }
        );
      }
    }

    if (path.startsWith("price-periods/")) {
      try {
        const periodId = path.replace("price-periods/", "");
        await deletePricePeriodAction(periodId);
        revalidateBookingCaches();
        return NextResponse.json({ success: true });
      } catch (err: any) {
        return NextResponse.json(
          { error: err?.message || "Failed to delete price period" },
          { status: 400 }
        );
      }
    }

    if (path.startsWith("media/folders/")) {
      try {
        const folderId = path.replace("media/folders/", "");
        await deleteMediaFolderAction(folderId);
        return NextResponse.json({ success: true });
      } catch (err: any) {
        return NextResponse.json(
          { error: err?.message || "Failed to delete folder" },
          { status: 400 }
        );
      }
    }

    if (path.startsWith("media/")) {
      try {
        const mediaId = path.replace("media/", "");
        await deleteMediaAction(mediaId);
        return NextResponse.json({ success: true });
      } catch (err: any) {
        return NextResponse.json(
          { error: err?.message || "Failed to delete media" },
          { status: 400 }
        );
      }
    }

    if (path === "bookings/discrepancies" || path.startsWith("bookings/discrepancies/")) {
      const auth = await verifyAdminAuth(req);
      if (!auth.authorized) {
        return NextResponse.json(
          { error: auth.status === 403 ? "Forbidden" : "Unauthorized" },
          { status: auth.status || 401 }
        );
      }
      try {
        const id = path.startsWith("bookings/discrepancies/")
          ? path.replace("bookings/discrepancies/", "")
          : req.nextUrl.searchParams.get("id") || undefined;
        const result = await clearBookingDiscrepanciesAction(id);
        return NextResponse.json(result);
      } catch (err: any) {
        return NextResponse.json({ error: err?.message }, { status: 500 });
      }
    }
  }

  return NextResponse.json({ error: "Endpoint not found" }, { status: 404 });
}
