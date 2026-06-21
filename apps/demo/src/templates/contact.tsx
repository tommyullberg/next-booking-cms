"use client";

import React from "react";
import { CMSField, CMSPageData } from "@next-booking/cms-core";
import { DemoSiteLayout } from "../components/site-layout";
import { PageHeroBanner } from "../components/page-hero-banner";

export function ContactTemplate({ page }: { page: CMSPageData }) {
  return (
    <DemoSiteLayout page={page}>
      <PageHeroBanner
        page={page}
        introLabel="Introduktion"
        heightClassName="h-[240px] sm:h-[290px]"
      />

      <div className="max-w-4xl mx-auto w-full">
        <CMSField.Group
          as="div"
          texts={[3, 4]}
          className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-card p-6 sm:p-8 shadow-xs border-l-4 border-l-sky-600 dark:border-l-sky-500 space-y-4"
        >
          <CMSField.Text
            nbr={3}
            as="div"
            variant="richtext"
            toolbar="standard"
            label="Kontaktuppgifter"
            className="text-sm text-slate-800 dark:text-foreground leading-relaxed font-medium"
          />
          <CMSField.Text
            nbr={4}
            as="div"
            variant="richtext"
            toolbar="standard"
            label="Övrig information"
            className="text-sm text-slate-600 dark:text-muted-foreground leading-relaxed"
          />
        </CMSField.Group>
      </div>
    </DemoSiteLayout>
  );
}
