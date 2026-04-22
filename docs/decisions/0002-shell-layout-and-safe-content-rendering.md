# Decision 0002: Shell Layout And Safe Content Rendering

## Status

Accepted as the current inline rendering strategy.

## Date

2026-04-05

## Context

Decision 0001 established that inline translation needs three conceptual layers:

- block for vertical rhythm
- shell for reading-column alignment
- content for visual integration

This follow-up decision records the first concrete implementation that was validated against two different production sites with conflicting layout patterns.

## Problem

Two failure modes appeared in live browser testing:

### Anthropic

Observed on:

- `https://www.anthropic.com/features/81k-interviews`

Failure:

- translated content shifted left out of the original reading column

Cause:

- the translation wrapper stretched full width
- translated content lost the source element's centered margins

### OpenAI Developers

Observed on:

- `https://developers.openai.com/cookbook/examples/codex/codex_mcp_agents_sdk/building_consistent_workflows_codex_cli_agents_sdk`

Failure:

- translated headings rendered inside a half-width or right-shifted area

Cause:

- source headings used `flex` layout for title text plus copy-link button
- translated content reused source classes
- the translation shell also inherited `display: flex`
- even after moving divider and controls outside the translated heading node, the shell still carried layout semantics that did not belong to the translation block

## Decision

The extension now follows these rules:

1. `inline-translate-panel` controls only insertion and vertical rhythm.
2. `inline-translate-shell` copies source width, max-width, margins, padding, and text alignment.
3. `inline-translate-shell` must not inherit source `flex`, `grid`, or inline display modes.
4. `inline-translate-content` may still reuse the source tag and source classes, but extension inline styles must neutralize layout-sensitive properties:
   - `display: block`
   - `width: 100%`
   - `max-width: none`
   - `min-width: 0`
   - `margin: 0`
5. Typography is copied from computed style, not trusted to class reuse alone.

In short:

- shell copies layout results
- content copies appearance
- neither layer should re-enter the source component's interactive row layout

## Why This Is Preferred

This gives a generic solution with lower maintenance cost than per-site adaptation:

- Anthropic-style centered article columns are preserved because shell reproduces the source block's final horizontal placement.
- OpenAI-style flex headings are preserved because shell no longer acts like the original interactive heading row.
- The extension can still visually blend with the source by reusing tag semantics and safe typography.

## Validation Evidence

### Anthropic validation

Measured after applying the shell strategy:

- source left: `272`
- shell left: `272`
- content left: `272`
- source width: `640`
- shell width: `640`
- content width: `640`

### OpenAI Developers validation

Measured after forcing shell to normalize away `flex`:

- source left: `288`
- shell left: `288`
- content left: `288`
- source width: `848`
- shell width: `848`
- content width: `848`

These measurements were taken by injecting a translation block with the same structure and style rules as the extension, then comparing bounding boxes in DevTools.

## Consequences

### Positive

- one generic rendering strategy works across two very different article systems
- layout is now driven by computed results instead of site-specific class assumptions
- future site overrides can become rarer and narrower

### Tradeoff

- source class reuse is no longer trusted as the main mechanism for layout fidelity
- some sites may still need additional style copying for unusual typography, list indentation, or decorative effects

## Rules For Future Changes

- Do not let shell inherit `flex`, `grid`, or inline display semantics from the source node.
- Do not use source classes as the primary mechanism for alignment.
- If a future bug appears, first ask whether it belongs to:
  - block rhythm
  - shell alignment
  - content appearance
- Only add site-specific rules after proving the three-layer generic model is insufficient.
