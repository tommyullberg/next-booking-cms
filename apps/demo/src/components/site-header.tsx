"use client";

import React, { useState, useRef } from "react";
import Link from "next/link";
import { Menu, X } from "lucide-react";
import {
  CMSPageData,
  CMSNavigationSection,
  CmsBrandLogo,
  PublicLanguageSwitcher,
  getLanguageMeta,
  getNavigationUiCopy,
} from "@next-booking/cms-core";
import { ThemeToggle } from "./theme-toggle";
import { MobileMenu } from "./mobile-menu";

export interface SiteHeaderProps {
  page: CMSPageData;
  isMenuOpen?: boolean;
  onToggleMenu?: () => void;
  onCloseMenu?: () => void;
}

export function SiteHeader({
  page,
  isMenuOpen: controlledMenuOpen,
  onToggleMenu,
  onCloseMenu,
}: SiteHeaderProps) {
  const [internalMenuOpen, setInternalMenuOpen] = useState(false);
  const isMenuOpen = controlledMenuOpen !== undefined ? controlledMenuOpen : internalMenuOpen;
  const menuButtonRef = useRef<HTMLButtonElement>(null);

  const toggleMenu = () => {
    if (onToggleMenu) {
      onToggleMenu();
    } else {
      setInternalMenuOpen((prev) => !prev);
    }
  };

  const closeMenu = () => {
    if (onCloseMenu) {
      onCloseMenu();
    } else {
      setInternalMenuOpen(false);
    }
  };

  const navSections: CMSNavigationSection[] = page.navigation_sections || [];
  const rootSection = navSections.find((s) => s.is_root);
  const currentPageIdNum = Number(page.id);
  const currentLocale =
    page.language_context?.currentLocale || page.current_locale || "sv";
  const navCopy = getNavigationUiCopy(currentLocale);

  // Build concise desktop top-level links from navigation sections (max 5 visible)
  const desktopNavItems: Array<{
    key: string;
    label: string;
    href: string;
    isActive: boolean;
    fallbackLocale?: string | null;
  }> = [];

  if (rootSection) {
    const isRootActive =
      currentPageIdNum === 1001 ||
      (rootSection.start_page_id != null &&
        currentPageIdNum === Number(rootSection.start_page_id));
    desktopNavItems.push({
      key: rootSection.id,
      label: rootSection.name || "Hem",
      href: rootSection.start_page_url || "/",
      isActive: isRootActive,
      fallbackLocale: rootSection.fallback_locale,
    });
  }

  for (const sec of navSections) {
    if (sec.is_root || !sec.start_page_url) continue;
    const isSectionActive =
      (sec.start_page_id != null &&
        currentPageIdNum === Number(sec.start_page_id)) ||
      sec.items.some((item) => Number(item.id) === currentPageIdNum);
    desktopNavItems.push({
      key: sec.id,
      label: sec.name,
      href: sec.start_page_url,
      isActive: isSectionActive,
      fallbackLocale: sec.fallback_locale,
    });
  }

  const visibleDesktopNavItems = desktopNavItems.slice(0, 5);

  return (
    <header
      className={`border-b border-neutral-300 dark:border-slate-800 bg-neutral-200/95 dark:bg-slate-900/90 shadow-xs shadow-black/5 dark:shadow-none backdrop-blur-md sticky top-0 ${
        isMenuOpen ? "z-[60]" : "z-40"
      }`}
    >
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 h-14 flex items-center justify-between gap-4 relative">
        <Link href={rootSection?.start_page_url || "/"} className="flex items-center gap-3 shrink-0 group">
          <CmsBrandLogo
            variant="auto"
            heightClassName="h-7 sm:h-8"
            className="group-hover:opacity-95 transition-opacity"
          />
          <span className="hidden sm:inline-block h-4 w-px bg-neutral-400/60 dark:bg-slate-700" />
          <span className="inline-flex items-center gap-1.5 rounded-md border border-sky-600/35 dark:border-sky-500/30 bg-sky-500/15 dark:bg-sky-500/10 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-widest text-sky-700 dark:text-sky-400">
            <span className="h-1.5 w-1.5 rounded-full bg-sky-600 dark:bg-sky-400" />
            <span>
              Demo<span className="hidden lg:inline"> Template</span>
            </span>
          </span>
        </Link>

        {visibleDesktopNavItems.length > 0 && (
          <nav
            aria-label={navCopy.mainNavAriaLabel}
            className="hidden md:flex items-center gap-5"
          >
            {visibleDesktopNavItems.map((item) => {
              const fallbackTooltip = item.fallbackLocale
                ? navCopy.fallbackLanguageTooltip(
                    getLanguageMeta(item.fallbackLocale).nativeName
                  )
                : undefined;
              return (
                <Link
                  key={item.key}
                  href={item.href}
                  title={fallbackTooltip}
                  aria-current={item.isActive ? "page" : undefined}
                  className={`inline-flex items-center gap-1.5 text-xs transition-colors whitespace-nowrap ${
                    item.isActive
                      ? "font-semibold text-neutral-950 dark:text-white"
                      : "font-medium text-neutral-700 dark:text-slate-300 hover:text-neutral-950 dark:hover:text-white"
                  }`}
                >
                  <span>{item.label}</span>
                  {item.fallbackLocale && (
                    <span className="rounded border border-neutral-300 dark:border-slate-700 bg-neutral-100 dark:bg-slate-800 px-1 py-px text-[9px] font-semibold uppercase tracking-wide text-neutral-500 dark:text-slate-400">
                      {item.fallbackLocale.toUpperCase()}
                    </span>
                  )}
                </Link>
              );
            })}
          </nav>
        )}

        <div className="flex items-center gap-2 shrink-0">
          <div className="hidden sm:block">
            <PublicLanguageSwitcher page={page} variant="dropdown" />
          </div>
          <div className="hidden sm:block">
            <ThemeToggle />
          </div>
          <button
            ref={menuButtonRef}
            type="button"
            onClick={toggleMenu}
            aria-expanded={isMenuOpen}
            aria-haspopup="dialog"
            aria-label={navCopy.toggleMenuAriaLabel}
            className="inline-flex items-center gap-2 rounded-xl border border-neutral-300 dark:border-slate-700 bg-neutral-50 dark:bg-slate-900 px-3 py-1.5 text-xs font-semibold text-foreground shadow-xs hover:bg-white dark:hover:bg-slate-800 transition"
          >
            {isMenuOpen ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
            <span className="hidden min-[480px]:inline">{navCopy.menuButtonLabel}</span>
          </button>
        </div>

        {/* Anchored Floating Dropdown Mobile Menu */}
        <MobileMenu
          isOpen={isMenuOpen}
          onClose={closeMenu}
          sections={navSections}
          currentPageId={page.id}
          page={page}
          triggerRef={menuButtonRef}
        />
      </div>
    </header>
  );
}

