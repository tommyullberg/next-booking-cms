"use client";

import React from "react";
import { CMSField, AvailabilitySearch, CMSPageData } from "@next-booking/cms-core";
import { DemoSiteLayout } from "../components/site-layout";

export function StartpageTemplate({ page }: { page: CMSPageData }) {
  return (
    <DemoSiteLayout page={page}>
      <section className="text-center space-y-4 max-w-3xl mx-auto">
        <CMSField.Text
          nbr={1}
          as="h1"
          variant="singleline"
          label="Rubrik (blir H1)"
          fallbackToPageTitle
          className="text-4xl md:text-5xl font-extrabold tracking-tight leading-tight text-slate-900 dark:text-foreground"
        />

        <div className="mx-auto h-1 w-16 rounded-full bg-linear-to-r from-sky-600 to-cyan-400" />

        <CMSField.Text
          nbr={2}
          as="div"
          variant="richtext"
          label="Ingress"
          toolbar="minimal"
          className="text-base text-slate-600 dark:text-muted-foreground leading-relaxed"
        />
      </section>

      <CMSField.Image
        nbr={1}
        alt={page.page_title}
        wrapperClassName="overflow-hidden rounded-3xl border border-neutral-300 dark:border-border bg-neutral-100 dark:bg-card p-2 shadow-2xl shadow-black/10"
        className="w-full h-auto object-cover rounded-2xl max-h-[480px]"
      />

      <section id="booking" className="space-y-6">
        <CMSField.Group texts={[3, 4]} className="text-center max-w-xl mx-auto space-y-1.5">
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
            className="text-xs text-slate-600 dark:text-muted-foreground"
          />
        </CMSField.Group>

        <AvailabilitySearch />
      </section>
    </DemoSiteLayout>
  );
}
