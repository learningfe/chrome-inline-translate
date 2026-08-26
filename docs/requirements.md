# Requirements

## Background

This project is a browser extension for article and documentation pages. It uses Chrome built-in on-device AI capabilities to translate page content inline, paragraph by paragraph, without replacing the original page.

The original target example was English-to-Chinese, but the product direction is broader: a configurable inline translation tool for meaningful article-like content.

## Original User Goals

1. Build a browser extension that translates meaningful content inline on the current page.
2. Show translation as an optional action, not as a forced full-page rewrite.
3. Translate at paragraph-level granularity by default.
4. Allow one-click translation of all eligible content on a page.
5. Only target meaningful article/document text, not every string on the page.
6. Keep the translated content visually integrated with the original article.

## Core Experience

### Paragraph Translation

- When hovering a translatable content block, show a small action button near that block.
- Clicking the button inserts the translation below the original content.
- The inserted translation must be collapsible.
- The collapse action should live near the translated content, not on the hover trigger.

### Bulk Translation

- Users can trigger translation for all eligible content on the current page from the popup.
- Bulk translation should use the same rendering rules as single-block translation.

### Popup Responsibility

- Popup is the place for runtime capability readiness, language configuration, and page-level actions.
- Popup can add or remove the current site from a translation blacklist in one click.
- If Translator API resources are not ready, the page should not expose translation hover buttons yet.
- Runtime status should be explicit and technically accurate.

## Definition Of Translatable Content

Translatable content means meaningful article/document text inside semantic HTML elements such as:

- headings
- paragraphs
- blockquotes
- captions
- lists

Non-goals:

- translating arbitrary chrome/UI text
- translating navigation, utility labels, badges, footers, and other low-value strings by default
- hand-tuning every site as the primary strategy

## Configuration Requirements

- Allow configuration of globally translatable selectors.
- Allow site-specific selector overrides.
- Allow a hostname blacklist so translation never triggers on those sites.
- Source language can be auto-detected.
- Target language should default from browser preference, be selectable from supported languages, and persist.

## UX Quality Bar

The extension should feel like the translation belongs to the page.

This means:

- translation should align with the same reading column as the source text
- translation should preserve article rhythm and spacing
- original and translation should look naturally interleaved
- translation should inherit as much of the source visual style as possible without breaking layout

The Angular Chinese docs experience at `https://v10.angular.cn/docs` is a reference for the desired feel: translated and source content coexist naturally, with strong continuity of layout and reading flow.

## Layout Principles

- Source and translation should be aligned by reading column, not just by DOM adjacency.
- Translation should be close to the source block.
- Translation-to-next-block spacing should preserve the source article's cadence.
- The solution should be generic and low-maintenance across article/document websites.
- Site-specific fixes should be reserved for true edge cases.

## Functional Requirements

- Support Chrome MV3.
- Use Chrome built-in Translator API where available.
- Use Chrome built-in Language Detector API when source language is set to auto-detect.
- Gracefully handle unsupported, downloadable, downloading, ready, and error runtime states.
- Blacklisted sites must not show hover buttons, must not translate on click, and must not accept page-level translate-all.

## Non-Functional Requirements

- Prefer one generic layout strategy over per-site adaptation.
- Keep implementation maintainable and explainable.
- Preserve a traceable record of original product intent and later technical decisions.

