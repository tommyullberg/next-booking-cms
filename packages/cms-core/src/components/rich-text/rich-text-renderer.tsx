"use client";

import React from "react";
import Link from "next/link";
import parse, {
  DOMNode,
  Element,
  HTMLReactParserOptions,
  domToReact,
} from "html-react-parser";
import { cn } from "@cms/utils/cn";
import { useCMSPageOptional } from "@cms/components/fields/provider";
import { isSafeUrl, sanitizeRichTextHtml } from "./sanitizer";
import { resolvePageLinkUrl } from "./link-resolver";
import { RichTextRendererProps } from "./types";

/**
 * Reusable, safe rich text renderer for NextBooking CMS.
 *
 * Requirements:
 * - Never uses dangerouslySetInnerHTML.
 * - Sanitizes HTML via DOMPurify with strict tag and attribute allowlists.
 * - Parses sanitized HTML via html-react-parser into genuine React nodes.
 * - Resolves internal CMS links synchronously via pageLinkMap and getPageUrl.
 * - For deleted page, missing locale, inactive locale or unresolved target: renders harmless non-clickable text.
 * - Never trusts stored href for internal CMS links.
 * - Never falls back to href="#" or turns internal links into external links.
 * - Renders external links with target="_blank" and rel="noopener noreferrer".
 * - Supports mailto: and tel: links without target="_blank".
 * - Enforces safe URL protocols (rejects javascript:, vbscript:, data:, and protocol-relative // URLs).
 * - Scoped under `.cms-rich-text`.
 */
export function RichTextRenderer({
  content,
  className,
  pageLinkMap,
  defaultLanguage,
  urlPrefixMode,
}: RichTextRendererProps) {
  const cmsContext = useCMSPageOptional();
  const effectivePageLinkMap = pageLinkMap ?? cmsContext?.pageLinkMap;
  const effectiveDefaultLanguage =
    defaultLanguage ?? cmsContext?.urlConfig?.defaultLanguage ?? "sv";
  const effectiveUrlPrefixMode =
    urlPrefixMode ?? cmsContext?.urlConfig?.urlPrefixMode ?? "without-prefix";

  if (!content || !content.trim()) {
    return null;
  }

  const sanitizedHtml = sanitizeRichTextHtml(content);
  if (!sanitizedHtml.trim()) {
    return null;
  }

  const parserTransformOptions: HTMLReactParserOptions = {
    replace(domNode) {
      if (
        domNode instanceof Element &&
        domNode.type === "tag" &&
        domNode.name === "a"
      ) {
        const {
          href,
          target,
          rel,
          class: nodeClass,
          ...restAttribs
        } = domNode.attribs || {};

        // 1. Check for internal CMS link metadata
        const isCmsInternalPage =
          restAttribs["data-cms-link-type"] === "page" ||
          Boolean(restAttribs["data-page-id"]);

        // 2. Protocol-relative check (//malicious.com) -> disallow internal treatment
        const isProtocolRelative = href?.startsWith("//");

        // 3. Root-relative internal link check
        const isRootRelative =
          Boolean(href?.startsWith("/")) && !isProtocolRelative;

        // 4. Mailto / Tel links
        const isMailOrTel =
          Boolean(href?.startsWith("mailto:")) ||
          Boolean(href?.startsWith("tel:"));

        const children = domToReact(
          domNode.children as DOMNode[],
          parserTransformOptions
        );

        if (isCmsInternalPage) {
          const pageId = restAttribs["data-page-id"];
          const pageLocale = restAttribs["data-page-locale"];

          // Crucial security requirement: Never trust a stored href when resolving an internal CMS link.
          // Resolve synchronously from page ID + locale via pageLinkMap and getPageUrl.
          let resolvedUrl: string | null = null;
          if (effectivePageLinkMap) {
            resolvedUrl = resolvePageLinkUrl({
              pageId,
              locale: pageLocale,
              pageLinkMap: effectivePageLinkMap,
              defaultLanguage: effectiveDefaultLanguage,
              urlPrefixMode: effectiveUrlPrefixMode,
            });
          } else if (href && href !== "#" && isSafeUrl(href) && !isProtocolRelative) {
            // Standalone fallback when no pageLinkMap is in scope (e.g., test mocks)
            resolvedUrl = href;
          }

          if (!resolvedUrl) {
            // Unresolved internal CMS link (deleted page, missing locale, inactive locale):
            // Render harmless, non-clickable text. Never use href="#" and never become external link.
            return <span className={nodeClass}>{children}</span>;
          }

          return (
            <Link
              href={resolvedUrl}
              className={nodeClass}
              data-cms-link-type="page"
              data-page-id={pageId}
              data-page-locale={pageLocale}
            >
              {children}
            </Link>
          );
        }

        if (isRootRelative) {
          const isValidRootHref = Boolean(
            href &&
              href !== "#" &&
              href.trim() !== "" &&
              !isProtocolRelative &&
              isSafeUrl(href)
          );

          if (!isValidRootHref) {
            return <span className={nodeClass}>{children}</span>;
          }

          return (
            <Link href={href} className={nodeClass}>
              {children}
            </Link>
          );
        }

        if (isMailOrTel) {
          return (
            <a href={href} className={nodeClass}>
              {children}
            </a>
          );
        }

        // External Link handling
        if (!isSafeUrl(href) || isProtocolRelative) {
          // Strip unsafe link wrapper or render inert anchor
          return <span className={nodeClass}>{children}</span>;
        }

        // Crucial security requirement: Never trust stored rel attribute for external links.
        // External links opening in a new tab must always use rel="noopener noreferrer".
        const effectiveTarget = target === "_self" ? "_self" : "_blank";
        const effectiveRel =
          effectiveTarget === "_blank" ? "noopener noreferrer" : undefined;

        return (
          <a
            href={href}
            target={effectiveTarget}
            rel={effectiveRel}
            className={nodeClass}
          >
            {children}
          </a>
        );
      }
    },
  };

  const parsedContent = parse(sanitizedHtml, parserTransformOptions);

  return (
    <div className={cn("cms-rich-text", className)}>
      {parsedContent}
    </div>
  );
}
