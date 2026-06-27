"use client";

import React from "react";
import { useSession } from "next-auth/react";
import {
  CMSField,
  CMSPageData,
  resolveLocalizedPageTitle,
  useCMSPage,
  useEditorStore,
} from "@next-booking/cms-core";

export interface PageHeroBannerProps {
  page: CMSPageData;
  titleLabel?: string;
  introLabel?: string;
  heightClassName?: string;
  imagePositionClassName?: string;
  hasOverlappingBelow?: boolean;
  badges?: React.ReactNode;
}

export function PageHeroBanner({
  page,
  titleLabel = "Rubrik (blir H1)",
  introLabel = "Ingress",
  heightClassName = "h-[280px] sm:h-[340px]",
  imagePositionClassName = "object-center",
  hasOverlappingBelow = false,
  badges,
}: PageHeroBannerProps) {
  const { data: session } = useSession();
  const { getField } = useCMSPage();
  const { mode, adminLanguage } = useEditorStore();

  const hasHeroImage = Boolean(getField(1, "IMAGE")?.image?.file_url);
  const isImageEditing = Boolean(session?.user) && mode === "image";
  const isSv = adminLanguage === "sv";

  if (hasHeroImage) {
    return (
      <section className="relative overflow-hidden rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-slate-900 shadow-lg shadow-slate-950/10 dark:shadow-black/40">
        <CMSField.Image nbr={1} alt={resolveLocalizedPageTitle(page)}>
          {(imageUrl, _field, altText) => (
            <img
              src={imageUrl}
              alt={altText}
              fetchPriority="high"
              decoding="async"
              className={`w-full ${heightClassName} object-cover ${imagePositionClassName} block`}
            />
          )}
        </CMSField.Image>

        {/* Bottom gradient scrim for legible text overlay */}
        <div
          className="absolute inset-0 bg-gradient-to-t from-slate-950/85 via-slate-950/35 to-slate-950/10 pointer-events-none"
          aria-hidden="true"
        />

        {isImageEditing && (
          <div className="pointer-events-none absolute top-3 right-3 z-20 rounded-full border border-amber-400/50 bg-slate-950/80 px-3 py-1 text-[11px] font-semibold text-amber-300 backdrop-blur-sm">
            {isSv
              ? "Klicka på bilden för att byta hero-bild"
              : "Click image to edit hero"}
          </div>
        )}

        <div
          className={`absolute inset-x-0 bottom-0 z-10 px-6 sm:px-9 ${
            hasOverlappingBelow ? "pb-12 sm:pb-16" : "pb-6 sm:pb-8"
          } pt-16 ${
            isImageEditing
              ? "pointer-events-none opacity-60 transition-opacity"
              : ""
          }`}
        >
          <div className="max-w-2xl space-y-2">
            {badges}
            <CMSField.Text
              nbr={1}
              as="h1"
              variant="singleline"
              label={titleLabel}
              fallbackToPageTitle
              className="text-2xl sm:text-4xl font-extrabold tracking-tight leading-tight text-white drop-shadow-xs"
            />
            <CMSField.Text
              nbr={2}
              as="div"
              variant="richtext"
              toolbar="minimal"
              label={introLabel}
              className="hero-banner-prose text-xs sm:text-sm text-slate-100/90 leading-relaxed max-w-xl"
            />
          </div>
        </div>
      </section>
    );
  }

  return (
    <section
      className={`rounded-2xl border border-slate-200 dark:border-slate-800 bg-card p-6 sm:p-8 ${
        hasOverlappingBelow ? "pb-12 sm:pb-16" : ""
      } space-y-3 shadow-xs`}
    >
      {badges}
      <CMSField.Text
        nbr={1}
        as="h1"
        variant="singleline"
        label={titleLabel}
        fallbackToPageTitle
        className="text-2xl sm:text-4xl font-extrabold tracking-tight leading-tight text-slate-900 dark:text-foreground"
      />
      <CMSField.Text
        nbr={2}
        as="div"
        variant="richtext"
        toolbar="minimal"
        label={introLabel}
        className="text-sm sm:text-base text-slate-600 dark:text-muted-foreground leading-relaxed max-w-2xl"
      />
      <CMSField.Image
        nbr={1}
        alt={page.page_title}
        className="mt-4 w-full rounded-xl"
      />
    </section>
  );
}
