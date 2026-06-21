"use client";

import React from "react";
import { CMSField, AvailabilitySearch, CMSPageData } from "@next-booking/cms-core";
import { DemoSiteLayout } from "../components/site-layout";
import { PageHeroBanner } from "../components/page-hero-banner";

export function StartpageTemplate({ page }: { page: CMSPageData }) {
  return (
    <DemoSiteLayout page={page}>
      <PageHeroBanner
        page={page}
        heightClassName="h-[320px] sm:h-[380px]"
        imagePositionClassName="object-bottom"
        hasOverlappingBelow
      />

      <section id="booking" className="space-y-5">
        <div className="relative z-20 -mt-10 sm:-mt-12 mx-2 sm:mx-6">
          <AvailabilitySearch />
        </div>

        <CMSField.Group
          texts={[3, 4]}
          className="text-center max-w-2xl mx-auto space-y-2 pt-2"
        >
          <CMSField.Text
            nbr={3}
            as="h2"
            variant="richtext"
            label="Sektionsrubrik"
            toolbar="standard"
            className="text-2xl font-bold tracking-tight text-slate-900 dark:text-foreground"
          />
          <CMSField.Text
            nbr={4}
            as="div"
            variant="richtext"
            label="Sektionsbeskrivning"
            toolbar="full"
            className="text-sm text-slate-600 dark:text-muted-foreground leading-relaxed"
          />
        </CMSField.Group>
      </section>
    </DemoSiteLayout>
  );
}
