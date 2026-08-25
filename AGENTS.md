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

## Cursor Cloud specific instructions

This is a zero-dependency Chrome MV3 extension: plain JS/HTML/CSS with no `package.json`, lockfile, build step, or git hooks. There is nothing to install. The dev toolchain is just Node (for static checks) and Google Chrome (to load and run the extension), both preinstalled on the VM.

### Lint / build / test

- No linter or build system. The only static gate is JS syntax checking, already listed under `Testing Map` and mirrored in `.github/workflows/release.yml`: `node --check content.js page-bridge.js popup.js options.js`.
- There is no packaged app to build for development; the "app" is the unpacked extension loaded into Chrome.

### Running and manually testing the extension

- The built-in Translator API (Gemini Nano) only actually provisions and translates in the **branded** Google Chrome at `/usr/bin/google-chrome-stable`. Chrome-for-Testing binaries (e.g. from `@puppeteer/browsers`) expose `Translator`/`LanguageDetector` but the model stays stuck `downloading`, so they cannot demonstrate real translation.
- Gotcha (the one that blocks automation): branded Chrome stable has **removed the `--load-extension` / `--disable-extensions-except` command-line switches**. Launching with those flags (directly or via puppeteer) silently loads only component extensions — the unpacked extension never appears. `--disable-features=DisableLoadExtensionCommandLineSwitch` does not re-enable it on this build.
- So load the extension the way `README.md` documents (`本地调试`): open `chrome://extensions`, turn on Developer mode, click "Load unpacked", and select the repo root. The unpacked ID is derived from the load path; for `/workspace` it is deterministically `mfcnnpgffdelhlegadfaiedfiklhjacl`.
- The popup must run in the extension origin. Open it as a tab at `chrome-extension://<id>/popup.html` (or via the toolbar icon). Opening `popup.html` over `file://` loads the HTML but breaks `chrome.storage` (`Cannot read properties of undefined (reading 'sync')`).
- Readiness gate: hover translate buttons only appear after the popup has prepared the Translator model to `Ready` for the selected pair (state lives in `chrome.storage.sync`). The default target language is inferred from the browser locale (an English profile resolves to `en`), so set 目标语言 to Chinese to exercise en→zh.
- For a local test page, serve article-like HTML over `http://` (content scripts match `<all_urls>` on http). `file://` pages additionally require enabling "Allow access to file URLs" per-extension, so http is simpler.
