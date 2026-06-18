"use client";

import React from "react";
import { CMSField, AvailabilitySearch, CMSPageData } from "@next-booking/cms-core";
import { DemoSiteLayout } from "../components/site-layout";

export function BookingOverviewTemplate({ page }: { page: CMSPageData }) {
  return (
    <DemoSiteLayout page={page}>
      <section className="text-center space-y-4 max-w-3xl mx-auto">
        <CMSField.Text
          nbr={1}
          as="h1"
          variant="singleline"
          label="Rubrik (blir H1)"
          fallbackToPageTitle
          className="text-3xl md:text-5xl font-extrabold tracking-tight text-slate-900 dark:text-foreground"
        />

        <div className="mx-auto h-1 w-16 rounded-full bg-gradient-to-r from-sky-600 to-cyan-400" />

        <CMSField.Text
          nbr={2}
          as="div"
          variant="richtext"
          toolbar="minimal"
          label="Ingress"
          className="text-base text-slate-600 dark:text-muted-foreground leading-relaxed"
        />
      </section>

      <CMSField.Image
        nbr={1}
        alt={page.page_title}
        wrapperClassName="overflow-hidden rounded-3xl border border-neutral-300 dark:border-border bg-neutral-100 dark:bg-card p-2 shadow-xl shadow-black/10"
        className="w-full h-auto object-cover rounded-2xl max-h-[420px]"
      />

      <section className="space-y-6">
        <AvailabilitySearch />
      </section>

      <CMSField.Group
        as="section"
        texts={[3, 4]}
        className="max-w-3xl mx-auto rounded-3xl border border-neutral-300 dark:border-border bg-neutral-100 dark:bg-card/60 p-6 sm:p-8 shadow-md shadow-black/5 space-y-3"
      >
        <CMSField.Text
          nbr={3}
          as="h2"
          variant="singleline"
          label="Sektionsrubrik"
          className="text-xl font-bold text-slate-900 dark:text-foreground"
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
