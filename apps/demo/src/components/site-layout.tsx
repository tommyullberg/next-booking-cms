"use client";

import React, { useState } from "react";
import {
  CMSPageProvider,
  InlineEditor,
  CMSQueryProvider,
  CMSPageData,
  CMSNavigationSection,
  formatTemplateLabel,
  resolveLocalizedPageTitle,
} from "@next-booking/cms-core";
import { ThemeToggle } from "./theme-toggle";
import { SiteHeader } from "./site-header";
import { SiteFooter } from "./site-footer";

export { ThemeToggle, SiteHeader, SiteFooter };

export const emptyFallbackPage: CMSPageData = {
  id: 1001,
  template_name: "startpage",
  page_title: "",
  slug: "/",
  status: "PUBLISHED",
  page_fields: [],
  navigation_sections: [],
};

export function DemoSiteLayout({
  page,
  children,
}: {
  page: CMSPageData;
  children: React.ReactNode;
}) {
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const isHomepage = Number(page.id) === 1001;
  const navSections: CMSNavigationSection[] = page.navigation_sections || [];
  const rootSection = navSections.find((s) => s.is_root);
  const templateLabel = formatTemplateLabel(
    isHomepage ? "startpage" : page.template_name || "article"
  );

  return (
    <CMSQueryProvider>
      <CMSPageProvider page={page} locale={(page as any).current_locale || "sv"}>
        <div
          data-page-id={page.id}
          data-template={page.template_name}
          className="min-h-screen bg-neutral-100 dark:bg-slate-950 text-foreground flex flex-col font-sans transition-colors duration-200"
        >
          {/* Extracted Header */}
          <SiteHeader
            page={page}
            isMenuOpen={isMenuOpen}
            onToggleMenu={() => setIsMenuOpen((prev) => !prev)}
            onCloseMenu={() => setIsMenuOpen(false)}
          />

          {/* Template Main Content */}
          <main className="flex-1 max-w-6xl w-full mx-auto bg-neutral-50 dark:bg-slate-900/35 min-[1153px]:border-x border-neutral-300/80 dark:border-slate-800/80 px-4 sm:px-6 lg:px-8 py-5 sm:py-7 space-y-6 sm:space-y-8">
            {/* Assigned Categories (if any on this page) */}
            {page.categories && page.categories.length > 0 && (
              <div className="flex flex-wrap items-center gap-2">
                {page.categories.map((cat) => (
                  <span
                    key={cat.id}
                    className="inline-flex items-center rounded-full border border-border bg-secondary px-3 py-1 text-xs font-medium text-secondary-foreground"
                  >
                    {cat.name}
                  </span>
                ))}
              </div>
            )}

            {children}
          </main>

          {/* Extracted Footer */}
          <SiteFooter
            brandName="NextBooking CMS"
            templateName={templateLabel}
            pageTitle={resolveLocalizedPageTitle(page)}
            homeHref={rootSection?.start_page_url || "/"}
          />

          {/* Floating Inline Editor Toolbar */}
          <InlineEditor adminUrl="/admin" />
        </div>
      </CMSPageProvider>
    </CMSQueryProvider>
  );
}
