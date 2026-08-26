# Decision 0003: Site Blacklist

## Status

Accepted as the current working direction.

## Observation

Eligible English article-like text appears on many sites the user does not want to translate. After Translator API is `Ready`, hover buttons and click-to-translate still fire on those pages. Per-site selector overrides are the wrong tool: the user wants the current site off, quickly, not a different selector set.

## Decision

- Persist a hostname list at `blockedHosts` inside `inlineTranslateConfig`.
- Popup exposes a one-click control for the current page's hostname: 屏蔽此站 / 取消屏蔽.
- Content script treats a blocked host as a hard gate: no hover button, no click translation, no translate-all. Existing panels collapse when the site becomes blocked.
- Options JSON remains the place to inspect or edit the full list.
- Matching uses the same domain rule as `siteRules`: an entry matches that host and its subdomains. Popup adds the exact current hostname; removing the current site deletes every list entry that matches it.

## Why this shape

- Popup already owns page-level actions and readiness. Adding the current site there keeps the fast path next to 翻译整页.
- Reusing `chrome.storage.sync` config avoids a second storage key and lets options edit the list with the rest of the rules.
- Exact-host add from the popup is predictable for "this site". Suffix matching still lets a parent domain in options cover a family of hosts.
- The gate lives in the content script, not in `manifest.json` `exclude_matches`.

## 2026-08-26: Live apply on the current tab

Observation:

- Writing `blockedHosts` to `chrome.storage.sync` alone did not reliably hide or restore hover buttons on an already-open article tab. A manual reload made the new gate take effect.

Decision:

- Popup still persists `blockedHosts` in the shared config.
- After the write, popup also sends `INLINE_TRANSLATE_APPLY_CONFIG` to the current page tab so that tab reloads config, collapses leftover panels, and re-evaluates the gate immediately.
- The storage listener still calls the same apply path so other open tabs converge when they receive the change.

## Non-goals

- No language-based auto-blacklist.
- No path-level or regex rules.
- No separate allowlist. A host is either blocked or it uses the normal readiness + selector rules.
