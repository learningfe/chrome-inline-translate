# AGENTS.md

This repository is maintained as a long-lived browser extension project. Treat this file as the entrypoint map for future work.

## First Read

Read files in this order before making product or architecture changes:

1. [`README.md`](/Users/Chris/Documents/Playground/chrome-inline-translate/README.md)
2. [`docs/requirements.md`](/Users/Chris/Documents/Playground/chrome-inline-translate/docs/requirements.md)
3. [`docs/decisions/0001-inline-translation-ux-and-layout.md`](/Users/Chris/Documents/Playground/chrome-inline-translate/docs/decisions/0001-inline-translation-ux-and-layout.md)
4. [`docs/decisions/0002-shell-layout-and-safe-content-rendering.md`](/Users/Chris/Documents/Playground/chrome-inline-translate/docs/decisions/0002-shell-layout-and-safe-content-rendering.md)
5. Relevant implementation files:
   - [`content.js`](/Users/Chris/Documents/Playground/chrome-inline-translate/content.js)
   - [`content.css`](/Users/Chris/Documents/Playground/chrome-inline-translate/content.css)
   - [`page-bridge.js`](/Users/Chris/Documents/Playground/chrome-inline-translate/page-bridge.js)
   - [`popup.js`](/Users/Chris/Documents/Playground/chrome-inline-translate/popup.js)
   - [`options.js`](/Users/Chris/Documents/Playground/chrome-inline-translate/options.js)

## Source Of Truth

- `docs/requirements.md`
  Purpose: product intent, non-goals, UX expectations, and success criteria.
- `docs/decisions/*.md`
  Purpose: architecture decisions, rejected paths, debugging history, and why the current direction exists.
- `README.md`
  Purpose: project overview, setup, runtime troubleshooting, and external references.

If code diverges from those docs, update the docs in the same change.

## Documentation Rules

- Keep `requirements.md` stable and user-intent focused.
- Do not rewrite history in decision docs. Add new sections with dates or create a new decision file.
- Record both:
  - what decision was made
  - what concrete failure or observation caused it
- When a bug is site-specific but reveals a general layout rule, document the general rule instead of only the site name.
- Site-specific overrides should be treated as exceptions. Document them only if the generic approach is insufficient.

## Testing Map

Use these layers of verification after changing inline rendering or translation flow:

1. Static checks
   - `node --check content.js`
   - `node --check popup.js`
   - `node --check options.js`
2. Extension reload
   - `chrome://extensions`
   - Reload the unpacked `Inline Translate` extension
3. Browser smoke tests
   - OpenAI Developers article pages
   - Anthropic feature/article pages
   - Any list-heavy article page
4. Layout checks
   - Source and translation should share the same reading column
   - Source-to-translation spacing should stay compact and predictable
   - Translation-to-next-block spacing should preserve article rhythm
   - List translation must remain `ul/ol > li`, not flattened text
5. Site blacklist checks
   - Popup can add the current hostname to `blockedHosts` in one click
   - A blocked host must not show hover buttons, must not translate on click, and must disable translate-all
   - Unblocking the current host restores the normal ready-state behavior
   - Blocking host A must not disable translation on an unrelated host B

## Known Important Test URLs

- OpenAI Developers
  - `https://developers.openai.com/cookbook/examples/codex/codex_mcp_agents_sdk/building_consistent_workflows_codex_cli_agents_sdk`
- Anthropic
  - `https://www.anthropic.com/features/81k-interviews`
- Angular Chinese docs inspiration
  - `https://v10.angular.cn/docs`

## Maintenance Expectations

- Prefer general layout solutions over per-site fixes.
- Separate layout replication from visual-style replication.
- Preserve original user goals even when implementation changes.
- When adding a new heuristic, explain:
  - why it is generic
  - what class of pages it improves
  - what risk it introduces
