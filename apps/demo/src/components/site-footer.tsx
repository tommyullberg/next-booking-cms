"use client";

import React from "react";
import Link from "next/link";
import { CmsBrandLogo } from "@next-booking/cms-core";

export interface SiteFooterProps {
  brandName?: string;
  templateName?: string;
  pageTitle?: string;
  homeHref?: string;
}

export function SiteFooter({
  templateName,
  pageTitle,
  homeHref = "/",
}: SiteFooterProps) {
  return (
    <footer className="border-t border-neutral-300 dark:border-slate-800 bg-neutral-200 dark:bg-slate-900/90 py-6 text-center text-xs text-neutral-600 dark:text-muted-foreground">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col sm:flex-row items-center justify-between gap-4">
        <div className="flex flex-wrap items-center justify-center sm:justify-start gap-3">
          <Link
            href={homeHref}
            className="inline-flex items-center hover:opacity-95 transition-opacity"
          >
            <CmsBrandLogo variant="auto" heightClassName="h-7" />
          </Link>
          {templateName && (
            <>
              <span className="hidden sm:inline-block h-4 w-px bg-neutral-400/60 dark:bg-slate-700" />
              <span className="inline-flex items-center gap-1.5 rounded-md border border-sky-600/35 dark:border-sky-500/30 bg-sky-500/15 dark:bg-sky-500/10 px-2 py-0.5 text-[10px] font-semibold tracking-wider text-sky-700 dark:text-sky-400">
                <span className="h-1.5 w-1.5 rounded-full bg-sky-600 dark:bg-sky-400" />
                <span>
                  Template: <span className="italic font-medium">{templateName}</span>
                </span>
              </span>
            </>
          )}
        </div>
        {pageTitle && <span className="font-medium text-neutral-700 dark:text-slate-400">{pageTitle}</span>}
      </div>
    </footer>
  );
}

