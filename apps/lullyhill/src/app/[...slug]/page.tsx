import type { Metadata } from "next";
import { redirect, notFound } from "next/navigation";
import {
  buildCmsPageMetadata,
  getCmsSettingsAction,
  resolvePageBySlugOrIdAction,
} from "@next-booking/cms-core/server";
import { LullyhillTemplateRenderer } from "../../templates";

export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string[] }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const [{ page }, settings] = await Promise.all([
    resolvePageBySlugOrIdAction(slug),
    getCmsSettingsAction(),
  ]);
  return buildCmsPageMetadata({
    page,
    settings,
    fallbackTitle: "Villa Lullyhill",
    fallbackDescription: "Gotlandic Luxury Boende",
  });
}

export default async function LullyhillDynamicPage({
  params,
}: {
  params: Promise<{ slug: string[] }>;
}) {
  const { slug } = await params;
  const { page, shouldRedirectToRoot } = await resolvePageBySlugOrIdAction(slug);

  if (shouldRedirectToRoot) {
    redirect("/");
  }

  if (!page) {
    notFound();
  }

  return <LullyhillTemplateRenderer page={page as any} />;
}
