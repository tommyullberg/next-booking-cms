"use client";

import React from "react";
import { CMSField, CMSPageData } from "@next-booking/cms-core";
import { DemoSiteLayout } from "../components/site-layout";
import { PageHeroBanner } from "../components/page-hero-banner";

export function ArticleTemplate({ page }: { page: CMSPageData }) {
  return (
    <DemoSiteLayout page={page}>
      <PageHeroBanner
        page={page}
        heightClassName="h-[250px] sm:h-[310px]"
      />

      <article className="max-w-4xl mx-auto w-full">
        <CMSField.Group
          as="div"
          texts={[3]}
          className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-card p-6 sm:p-8 shadow-xs"
        >
          <CMSField.Text
            nbr={3}
            as="div"
            variant="richtext"
            label="Brödtext"
            toolbar="standard"
            className="text-sm leading-relaxed text-slate-700 dark:text-foreground space-y-4"
          />
        </CMSField.Group>
      </article>
    </DemoSiteLayout>
  );
}
