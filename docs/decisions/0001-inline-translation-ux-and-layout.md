# Decision 0001: Inline Translation UX And Layout

## Status

Accepted as the current decision history and working direction.

## Why This Document Exists

This project evolved through live browser testing on real sites. Several seemingly reasonable rendering approaches failed once confronted with modern article layouts. This document records the path so future changes can build on evidence instead of re-learning the same lessons.

## Original Product Direction

The extension should be:

- a paragraph-level translation tool for articles and documentation
- optional and lightweight
- visually integrated with the original page
- generic across most sites, with per-site handling only for edge cases

## Major Decisions And Learnings

### 1. Translation should be inserted inline, not replace the source text

Reason:

- users need source and translation together for reading and comparison
- replacing original content loses trust and makes layout regression harder to reason about

Result:

- the product uses source-plus-translation interleaving instead of full replacement

### 2. Runtime readiness belongs in the popup, not in the page overlay

Observed issue:

- Chrome Translator API can expose `downloadable` or fail at `Translator.create()` even when the page UI is otherwise working

Decision:

- popup owns Translator API and Language Detector API state
- page hover buttons are hidden until translation capability is ready

Why:

- keeps page UI simple
- makes runtime failures legible
- avoids exposing broken translation entrypoints

### 3. List translation should be whole-list, not per-`li`

Observed issue:

- translating each `li` separately felt noisy and broke the sense of list cohesion

Decision:

- treat `ul/ol` as one translation unit
- reconstruct `li` structure after translation

Observed implementation pitfall:

- list markers like `[[ITEM_1]]` were modified by translation output into variants like `[[Item_1]]`

Decision:

- marker parsing must be tolerant of minor transformation, including case changes

### 4. Collapse action should live near the translated content

Observed issue:

- putting collapse back on the hover button made the source action overloaded and disconnected from the translated block

Decision:

- collapse lives at the end of the translated content block

### 5. Reusing source classes blindly is unsafe

Observed issue on OpenAI Developers:

- headings such as `h2/h3` used `flex` layouts and anchor-copy buttons
- copying source classes into the translated node caused divider/content/button to participate in the original heading row layout

Decision:

- translation needs an outer structure controlled by the extension
- content styling and layout control cannot be treated as the same thing

### 6. Wrapper layout is safer than direct sibling content cloning

Decision:

- use an outer translation wrapper controlled by the extension
- place divider, translated content, and collapse action inside that wrapper

Benefit:

- divider and controls no longer accidentally join source flex/grid layouts

### 7. Spacing must be controlled by the extension, not left to site defaults

Observed issue:

- source/translation and translation/next-block spacing varied wildly depending on source margins

Decision:

- extension computes compact source-to-translation spacing
- extension computes bounded translation-to-next-block spacing that preserves article rhythm

Current intent:

- source to translation should stay compact
- translation to next block should be `min(original block rhythm, extension minimum cap)`

### 8. The real generic problem is reading-column alignment

Observed issue on Anthropic:

- source blocks were centered using their own margins and width rules
- translated content reused tag and class but was wrapped in a full-width container
- extension CSS forced `width: 100%` and `margin: 0 !important`
- translated content lost the original block's horizontal positioning and shifted left

Measured example:

- source left: `272`
- translated left: `64`
- source width: `640`
- translated width: `640`
- source margin-left/right: `208px`
- translated margin-left/right: `0px`

Conclusion:

- DOM adjacency is not enough
- class reuse is not enough
- full-width wrapper plus margin reset breaks sites that center text via element-level margins

## Current Architectural Direction

The most promising generic approach is:

1. outer block controls insertion and vertical rhythm
2. inner shell reproduces the source block's computed layout result
3. innermost content reproduces source visual style

In short:

- block controls cadence
- shell controls alignment
- content controls appearance

This is preferred over:

- direct cloning of source class lists as the primary layout mechanism
- hand-tuning each website

## Preferred Generic Strategy

### Layout

- derive reading-column alignment from the source element's computed layout
- do not let extension helper styles override source horizontal placement by default
- do not rely on copied classes alone for layout fidelity

### Style

- preserve source tag semantics when possible
- preserve typography and visual styling where safe
- avoid inheriting layout-only behavior accidentally

### Site Overrides

- allowed only when the generic layout-shell strategy still fails
- should be treated as exceptions, not the first-line solution

## Practical Test Sites

### OpenAI Developers

Why it matters:

- complex article body
- headings with anchor buttons
- flex-based heading layouts
- list-heavy sections

### Anthropic feature articles

Why it matters:

- custom editorial layouts
- centered reading columns achieved via element-level margins
- long-form article rhythm and dense typography

### Angular Chinese docs

Why it matters:

- strong reference for desired inline bilingual reading experience
- shows the target product feel: source and translation coexist naturally in the same reading flow

## What To Avoid Repeating

- assuming copied `className` equals copied layout
- forcing `width: 100%` on translated content without checking how source alignment works
- forcing `margin: 0 !important` on translated content when the site uses element margins for horizontal centering
- solving generic layout problems with immediate site-specific patches

## Next Recommended Move

Refactor rendering toward a three-layer structure:

- `inline-translate-block`
- `inline-translate-shell`
- `inline-translate-content`

And explicitly separate:

- vertical rhythm policy
- horizontal alignment policy
- visual style reuse

