import type { Metadata } from "next";
import { notFound } from "next/navigation";
import {
  buildCmsPageMetadata,
  getCmsSettingsAction,
  resolvePageBySlugOrIdAction,
} from "@next-booking/cms-core/server";
import { DemoTemplateRenderer } from "../templates";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const [{ page }, settings] = await Promise.all([
    resolvePageBySlugOrIdAction("/"),
    getCmsSettingsAction(),
  ]);
  return buildCmsPageMetadata({
    page,
    settings,
    fallbackTitle: "NextBooking Demo",
    fallbackDescription: "NextBooking CMS Starter Demo",
  });
}

export default async function DemoHomePage() {
  const { page, isHiddenFromVisitor } = await resolvePageBySlugOrIdAction("/");
  if (isHiddenFromVisitor) {
    notFound();
  }
  return <DemoTemplateRenderer page={page as any} />;
}
