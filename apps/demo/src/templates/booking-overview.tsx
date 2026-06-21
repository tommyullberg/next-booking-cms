"use client";

import React from "react";
import { CMSField, AvailabilitySearch, CMSPageData } from "@next-booking/cms-core";
import { DemoSiteLayout } from "../components/site-layout";
import { PageHeroBanner } from "../components/page-hero-banner";

export function BookingOverviewTemplate({ page }: { page: CMSPageData }) {
  return (
    <DemoSiteLayout page={page}>
      <PageHeroBanner
        page={page}
        heightClassName="h-[270px] sm:h-[320px]"
        hasOverlappingBelow
      />

      <section className="space-y-6">
        <div className="relative z-20 -mt-9 sm:-mt-11 mx-2 sm:mx-6">
          <AvailabilitySearch />
        </div>
      </section>

      <CMSField.Group
        as="section"
        texts={[3, 4]}
        className="max-w-3xl mx-auto w-full rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-card p-6 sm:p-8 shadow-xs space-y-3"
      >
        <CMSField.Text
          nbr={3}
          as="h2"
          variant="singleline"
          label="Sektionsrubrik"
          className="text-xl font-bold tracking-tight text-slate-900 dark:text-foreground"
        />
        <CMSField.Text
          nbr={4}
          as="div"
          variant="richtext"
          toolbar="standard"
          label="Sektionsbeskrivning"
          className="text-sm text-slate-700 dark:text-muted-foreground leading-relaxed"
        />
      </CMSField.Group>
    </DemoSiteLayout>
  );
}
