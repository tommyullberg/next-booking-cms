import type { Metadata } from "next";
import { notFound } from "next/navigation";
import {
  buildCmsPageMetadata,
  getCmsSettingsAction,
  resolvePageBySlugOrIdAction,
} from "@next-booking/cms-core/server";
import { LullyhillTemplateRenderer } from "../templates";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const [{ page }, settings] = await Promise.all([
    resolvePageBySlugOrIdAction("/"),
    getCmsSettingsAction(),
  ]);
  return buildCmsPageMetadata({
    page,
    settings,
    fallbackTitle: "Villa Lullyhill",
    fallbackDescription: "Gotlandic Luxury Boende",
  });
}

export default async function LullyhillHomePage() {
  const { page, isHiddenFromVisitor } = await resolvePageBySlugOrIdAction("/");
  if (isHiddenFromVisitor) {
    notFound();
  }
  return <LullyhillTemplateRenderer page={page as any} />;
}
