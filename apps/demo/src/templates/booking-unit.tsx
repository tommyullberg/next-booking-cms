"use client";

import React from "react";
import { BedDouble, Maximize2, PawPrint } from "lucide-react";
import {
  CMSField,
  UnitCalendar,
  CMSPageData,
  formatPublicMessage,
  getPublicMessages,
  resolveLocalizedPageTitle,
} from "@next-booking/cms-core";
import { DemoSiteLayout } from "../components/site-layout";
import { PageHeroBanner } from "../components/page-hero-banner";

interface BookingUnitObject {
  id?: string;
  name?: string;
  bed_count?: number | null;
  size_sqm?: number | null;
  pets_allowed?: boolean | null;
  price_matrix?: {
    base_night_price?: number;
  } | null;
}

export function BookingUnitTemplate({ page }: { page: CMSPageData }) {
  const bookingObj = page.objects?.[0] as BookingUnitObject | undefined;
  const currentLocale =
    page.language_context?.currentLocale || page.current_locale || "sv";
  const unitMessages = getPublicMessages(currentLocale).bookingUnit;
  const localizedTitle = resolveLocalizedPageTitle(page);
  const objectId = bookingObj?.id || `unit-${page.id}`;
  const objectName =
    bookingObj?.name || localizedTitle || unitMessages.accommodationFallback;
  const basePrice = bookingObj?.price_matrix?.base_night_price || 2400;

  const hasSpecs =
    Boolean(bookingObj?.bed_count && bookingObj.bed_count > 0) ||
    Boolean(bookingObj?.size_sqm && bookingObj.size_sqm > 0) ||
    bookingObj?.pets_allowed === true;

  const specBadges = hasSpecs ? (
    <div className="flex flex-wrap items-center gap-1.5 pb-0.5">
      {bookingObj?.bed_count && bookingObj.bed_count > 0 ? (
        <span className="inline-flex items-center gap-1 rounded-full border border-white/20 bg-slate-950/65 px-2.5 py-0.5 text-[11px] font-medium text-white backdrop-blur-sm">
          <BedDouble className="w-3 h-3 text-sky-300" />
          <span>{formatPublicMessage(unitMessages.beds, { count: bookingObj.bed_count })}</span>
        </span>
      ) : null}
      {bookingObj?.size_sqm && bookingObj.size_sqm > 0 ? (
        <span className="inline-flex items-center gap-1 rounded-full border border-white/20 bg-slate-950/65 px-2.5 py-0.5 text-[11px] font-medium text-white backdrop-blur-sm">
          <Maximize2 className="w-3 h-3 text-sky-300" />
          <span>{bookingObj.size_sqm} {unitMessages.sqmUnit}</span>
        </span>
      ) : null}
      {bookingObj?.pets_allowed === true ? (
        <span className="inline-flex items-center gap-1 rounded-full border border-white/20 bg-slate-950/65 px-2.5 py-0.5 text-[11px] font-medium text-white backdrop-blur-sm">
          <PawPrint className="w-3 h-3 text-sky-300" />
          <span>{unitMessages.petsAllowed}</span>
        </span>
      ) : null}
    </div>
  ) : undefined;

  return (
    <DemoSiteLayout page={page}>
      <PageHeroBanner
        page={page}
        titleLabel="Objektets rubrik"
        introLabel="Kort sammanfattning"
        heightClassName="h-[270px] sm:h-[330px]"
        badges={specBadges}
      />

      <CMSField.Group
        as="section"
        texts={[3, 4]}
        className="space-y-3 max-w-4xl rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-card p-6 sm:p-8 shadow-xs border-l-4 border-l-sky-600 dark:border-l-sky-500"
      >
        <CMSField.Text
          nbr={3}
          as="h2"
          variant="singleline"
          label="Beskrivande rubrik"
          className="text-xl font-bold tracking-tight text-slate-900 dark:text-foreground"
        />
        <CMSField.Text
          nbr={4}
          as="div"
          variant="richtext"
          toolbar="standard"
          label="Detaljerad beskrivning"
          className="text-sm text-slate-700 dark:text-muted-foreground leading-relaxed"
        />
      </CMSField.Group>

      <CMSField.Group as="section" galleries={[1]} className="space-y-4">
        <CMSField.Gallery nbr={1} />
      </CMSField.Group>

      <section id="calendar" className="space-y-4">
        <UnitCalendar objectId={objectId} objectName={objectName} basePrice={basePrice} />
      </section>
    </DemoSiteLayout>
  );
}
