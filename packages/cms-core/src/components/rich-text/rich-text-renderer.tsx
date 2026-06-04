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
import { isSafeUrl, sanitizeRichTextHtml } from "./sanitizer";
import { RichTextRendererProps } from "./types";

/**
 * Reusable, safe rich text renderer for NextBooking CMS.
 *
 * Requirements:
 * - Never uses dangerouslySetInnerHTML.
 * - Sanitizes HTML via DOMPurify with strict tag and attribute allowlists.
 * - Parses sanitized HTML via html-react-parser into genuine React nodes.
 * - Renders internal CMS links as Next.js Link components.
 * - Renders external links with target="_blank" and rel="noopener noreferrer".
 * - Supports mailto: and tel: links without target="_blank".
 * - Enforces safe URL protocols (rejects javascript:, vbscript:, data:, and protocol-relative // URLs).
 * - Scoped under `.cms-rich-text`.
 */
export function RichTextRenderer({
  content,
  className,
}: RichTextRendererProps) {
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

        // 1. Protocol-relative check (//malicious.com) -> disallow internal treatment
        const isProtocolRelative = href?.startsWith("//");

        // 2. Check for internal CMS link metadata (cannot be protocol-relative)
        const isCmsInternalPage =
          !isProtocolRelative &&
          (restAttribs["data-cms-link-type"] === "page" ||
            Boolean(restAttribs["data-page-id"]));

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

        if (isCmsInternalPage || isRootRelative) {
          // Render as Next.js Link. If href is missing or invalid, fall back safely to "#"
          const safeInternalHref =
            href && isSafeUrl(href) && !isProtocolRelative ? href : "#";

          return (
            <Link
              href={safeInternalHref}
              className={nodeClass}
              data-cms-link-type={restAttribs["data-cms-link-type"]}
              data-page-id={restAttribs["data-page-id"]}
              data-page-locale={restAttribs["data-page-locale"]}
            >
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
