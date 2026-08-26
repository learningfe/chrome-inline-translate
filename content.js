const INLINE_TRANSLATE_STATE = {
  hoveredElement: null,
  button: null,
  config: null,
  runtime: null,
  ready: false,
  observer: null,
  translationCache: new WeakMap()
};

const STORAGE_KEY = "inlineTranslateConfig";
const RUNTIME_KEY = "inlineTranslateRuntime";
const BRIDGE_SOURCE = "inline-translate-bridge";
const SOURCE_ID_ATTR = "data-inline-translate-id";
const NORMALIZED_LANGUAGE_MAP = {
  "zh-cn": "zh",
  "zh-sg": "zh",
  "zh-hans": "zh",
  "zh-tw": "zh",
  "zh-hk": "zh",
  "zh-mo": "zh",
  "zh-hant": "zh",
  "pt-br": "pt",
  "pt-pt": "pt",
  "en-us": "en",
  "en-gb": "en"
};
const DEFAULT_CONFIG = {
  sourceLanguage: "auto",
  targetLanguage: "zh",
  minTextLength: 24,
  maxTextLength: 2800,
  selectors: [
    "article h1",
    "article h2",
    "article h3",
    "article h4",
    "article h5",
    "article h6",
    "article p",
    "article ul",
    "article ol",
    "article blockquote",
    "article figcaption",
    "main h1",
    "main h2",
    "main h3",
    "main h4",
    "main h5",
    "main h6",
    "main p",
    "main ul",
    "main ol",
    "main blockquote",
    "main figcaption"
  ],
  siteRules: {
    "medium.com": {
      selectors: ["article h1", "article h2", "article p", "article ul", "article ol", "article figcaption"]
    },
    "developer.chrome.com": {
      selectors: ["main h1", "main h2", "main h3", "main p", "main ul", "main ol", "main blockquote"]
    }
  },
  blockedHosts: []
};

function normalizeLanguageCode(language) {
  if (!language || language === "auto") {
    return language;
  }

  const canonical = String(language).trim().toLowerCase();
  if (NORMALIZED_LANGUAGE_MAP[canonical]) {
    return NORMALIZED_LANGUAGE_MAP[canonical];
  }

  return canonical.split("-")[0];
}

function normalizeConfig(config) {
  return {
    ...config,
    sourceLanguage: normalizeLanguageCode(config?.sourceLanguage) || "auto",
    targetLanguage: normalizeLanguageCode(config?.targetLanguage) || "zh",
    selectors: normalizeSelectorList(config?.selectors || DEFAULT_CONFIG.selectors),
    siteRules: normalizeSiteRules(config?.siteRules || DEFAULT_CONFIG.siteRules),
    blockedHosts: normalizeBlockedHosts(config?.blockedHosts)
  };
}

function normalizeSelectorList(selectors) {
  const normalized = [];

  for (const selector of selectors || []) {
    if (selector === "article li") {
      normalized.push("article ul", "article ol");
      continue;
    }

    if (selector === "main li") {
      normalized.push("main ul", "main ol");
      continue;
    }

    normalized.push(selector);
  }

  return [...new Set(normalized)];
}

function normalizeSiteRules(siteRules) {
  const normalizedEntries = Object.entries(siteRules || {}).map(([domain, rule]) => {
    return [
      domain,
      {
        ...rule,
        selectors: normalizeSelectorList(rule?.selectors || [])
      }
    ];
  });

  return Object.fromEntries(normalizedEntries);
}

function canonicalizeHost(value) {
  const raw = String(value || "").trim().toLowerCase();
  if (!raw) {
    return "";
  }

  try {
    if (raw.includes("://")) {
      return new URL(raw).hostname.toLowerCase();
    }
  } catch {
    return "";
  }

  return raw.replace(/\/.*$/, "").replace(/^\.+|\.+$/g, "");
}

function normalizeBlockedHosts(hosts) {
  if (!Array.isArray(hosts)) {
    return [];
  }

  return [...new Set(hosts.map(canonicalizeHost).filter(Boolean))];
}

function hostnameMatchesRule(hostname, ruleHost) {
  // Same domain rule as siteRules: listing example.com also covers docs.example.com.
  return hostname === ruleHost || hostname.endsWith(`.${ruleHost}`);
}

function isHostBlocked(hostname, blockedHosts) {
  if (!hostname) {
    return false;
  }

  return (blockedHosts || []).some((blockedHost) => hostnameMatchesRule(hostname, blockedHost));
}

function isCurrentHostBlocked() {
  return isHostBlocked(window.location.hostname, INLINE_TRANSLATE_STATE.config?.blockedHosts);
}

function translationTriggersEnabled() {
  return translatorIsReady() && !isCurrentHostBlocked();
}

function mergeConfig(baseConfig, hostname) {
  const nextConfig = structuredClone(baseConfig);
  const siteRule = Object.entries(baseConfig.siteRules || {}).find(([domain]) => {
    return hostname === domain || hostname.endsWith(`.${domain}`);
  });

  if (siteRule) {
    const [, rule] = siteRule;
    if (Array.isArray(rule.selectors) && rule.selectors.length > 0) {
      nextConfig.selectors = rule.selectors;
    }
  }

  return nextConfig;
}

async function loadConfig() {
  const stored = await chrome.storage.sync.get([STORAGE_KEY, RUNTIME_KEY]);
  const merged = normalizeConfig({
    ...DEFAULT_CONFIG,
    ...(stored[STORAGE_KEY] || {})
  });

  if (!merged.siteRules) {
    merged.siteRules = DEFAULT_CONFIG.siteRules;
  }

  INLINE_TRANSLATE_STATE.config = mergeConfig(merged, window.location.hostname);
  INLINE_TRANSLATE_STATE.runtime = stored[RUNTIME_KEY] || null;
  return INLINE_TRANSLATE_STATE.config;
}

async function applyTranslationGate() {
  await loadConfig();
  INLINE_TRANSLATE_STATE.translationCache = new WeakMap();
  collapseAll();
  if (!translationTriggersEnabled()) {
    hideButton();
  }
}

function getLanguagePairKey() {
  const { sourceLanguage, targetLanguage } = INLINE_TRANSLATE_STATE.config || DEFAULT_CONFIG;
  return `${sourceLanguage}__${targetLanguage}`;
}

function translatorIsReady() {
  const pairKey = getLanguagePairKey();
  const runtime = INLINE_TRANSLATE_STATE.runtime;
  const translatorReady = runtime?.translator?.pairKey === pairKey && runtime?.translator?.status === "ready";
  const detectorReady = INLINE_TRANSLATE_STATE.config?.sourceLanguage !== "auto" || runtime?.detector?.status === "ready";
  return translatorReady && detectorReady;
}

function createButton() {
  const button = document.createElement("button");
  button.type = "button";
  button.className = "inline-translate-button";
  button.innerHTML = '<span class="inline-translate-badge">译</span><span>翻译</span>';
  button.addEventListener("click", onTranslateButtonClick);
  document.documentElement.appendChild(button);
  INLINE_TRANSLATE_STATE.button = button;
}

function setButtonBusy(isBusy, label) {
  if (!INLINE_TRANSLATE_STATE.button) {
    return;
  }

  INLINE_TRANSLATE_STATE.button.dataset.busy = String(isBusy);
  INLINE_TRANSLATE_STATE.button.querySelector("span:last-child").textContent = label;
}

function getCombinedSelectors() {
  return INLINE_TRANSLATE_STATE.config?.selectors?.join(",") || DEFAULT_CONFIG.selectors.join(",");
}

function extractText(element) {
  return (element?.innerText || "")
    .replace(/\s+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .replace(/[ \t]{2,}/g, " ")
    .trim();
}

function elementIsEligible(element) {
  if (!element || !(element instanceof HTMLElement)) {
    return false;
  }

  if (element.closest(".inline-translate-panel, .inline-translate-button")) {
    return false;
  }

  const style = window.getComputedStyle(element);
  if (style.display === "none" || style.visibility === "hidden") {
    return false;
  }

  const text = extractText(element);
  const { maxTextLength } = INLINE_TRANSLATE_STATE.config;
  const minTextLength = getMinTextLengthForElement(element);
  if (text.length < minTextLength || text.length > maxTextLength) {
    return false;
  }

  const alphaChars = (text.match(/[A-Za-z]/g) || []).length;
  if (alphaChars < Math.min(12, Math.ceil(text.length * 0.2))) {
    return false;
  }

  if (element.querySelector(getCombinedSelectors())) {
    const childCandidates = Array.from(element.querySelectorAll(":scope > *")).filter((child) => {
      return child.matches?.(getCombinedSelectors()) && extractText(child).length >= getMinTextLengthForElement(child);
    });

    if (childCandidates.length > 0) {
      return false;
    }
  }

  return true;
}

function getMinTextLengthForElement(element) {
  const baseMinTextLength = INLINE_TRANSLATE_STATE.config?.minTextLength ?? DEFAULT_CONFIG.minTextLength;

  if (element.matches?.("h1, h2, h3, h4, h5, h6")) {
    return Math.min(baseMinTextLength, 8);
  }

  return baseMinTextLength;
}

function findEligibleElement(startNode) {
  const selector = getCombinedSelectors();
  const element = startNode instanceof Element ? startNode.closest(selector) : null;
  return elementIsEligible(element) ? element : null;
}

function updateButtonPosition(element) {
  if (!INLINE_TRANSLATE_STATE.button || !element || !translationTriggersEnabled()) {
    return;
  }

  const rect = element.getBoundingClientRect();
  const top = window.scrollY + rect.bottom - 14;
  const left = Math.max(window.scrollX + rect.right - 84, window.scrollX + 12);

  INLINE_TRANSLATE_STATE.button.style.top = `${top}px`;
  INLINE_TRANSLATE_STATE.button.style.left = `${left}px`;
  INLINE_TRANSLATE_STATE.button.style.display = "inline-flex";
  INLINE_TRANSLATE_STATE.button.dataset.state = element.dataset.inlineTranslateState || "idle";
  INLINE_TRANSLATE_STATE.button.querySelector("span:last-child").textContent = "翻译";
}

function hideButton() {
  if (!INLINE_TRANSLATE_STATE.button) {
    return;
  }

  INLINE_TRANSLATE_STATE.button.style.display = "none";
  INLINE_TRANSLATE_STATE.hoveredElement = null;
}

function parsePixels(value) {
  const parsed = Number.parseFloat(value || "0");
  return Number.isFinite(parsed) ? parsed : 0;
}

function getFollowingContentElement(element) {
  let current = element.nextElementSibling;

  while (current?.classList.contains("inline-translate-panel")) {
    current = current.nextElementSibling;
  }

  return current;
}

function ensureSourceId(element) {
  if (!element.getAttribute(SOURCE_ID_ATTR)) {
    element.setAttribute(SOURCE_ID_ATTR, crypto.randomUUID());
  }

  return element.getAttribute(SOURCE_ID_ATTR);
}

function getSourceElementById(sourceId) {
  if (!sourceId) {
    return null;
  }

  return document.querySelector(`[${SOURCE_ID_ATTR}="${CSS.escape(sourceId)}"]`);
}

function applyPanelSpacing(panel, sourceElement) {
  const sourceStyle = window.getComputedStyle(sourceElement);
  const followingElement = getFollowingContentElement(sourceElement);
  const followingStyle = followingElement ? window.getComputedStyle(followingElement) : null;

  const sourceMarginBottom = parsePixels(sourceStyle.marginBottom);
  const followingMarginTop = parsePixels(followingStyle?.marginTop);
  const originalBlockGap = sourceMarginBottom + followingMarginTop;

  const preferredGapBefore = 6;
  const minimumGapAfter = 10;
  const preferredGapAfter = originalBlockGap > 0 ? Math.min(originalBlockGap, minimumGapAfter) : minimumGapAfter;

  panel.style.marginTop = `${preferredGapBefore - sourceMarginBottom}px`;
  panel.style.marginBottom = `${preferredGapAfter - followingMarginTop}px`;
}

function applyShellLayout(shell, sourceElement) {
  const sourceStyle = window.getComputedStyle(sourceElement);
  const display = sourceStyle.display;
  const normalizedDisplay = ["inline", "inline-block", "inline-flex", "flex", "inline-grid", "grid", "contents"].includes(display)
    ? "block"
    : display;

  shell.style.display = normalizedDisplay;
  shell.style.boxSizing = sourceStyle.boxSizing;
  shell.style.width = sourceStyle.width;
  shell.style.maxWidth = sourceStyle.maxWidth;
  shell.style.minWidth = sourceStyle.minWidth;
  shell.style.marginLeft = sourceStyle.marginLeft;
  shell.style.marginRight = sourceStyle.marginRight;
  shell.style.paddingLeft = sourceStyle.paddingLeft;
  shell.style.paddingRight = sourceStyle.paddingRight;
  shell.style.textAlign = sourceStyle.textAlign;
  shell.style.font = sourceStyle.font;
  shell.style.lineHeight = sourceStyle.lineHeight;
  shell.style.letterSpacing = sourceStyle.letterSpacing;
  shell.style.color = sourceStyle.color;
}

function applyContentPresentation(contentElement, sourceElement) {
  if (!contentElement || !sourceElement) {
    return;
  }

  const sourceStyle = window.getComputedStyle(sourceElement);

  contentElement.style.display = "block";
  contentElement.style.width = "100%";
  contentElement.style.maxWidth = "none";
  contentElement.style.minWidth = "0";
  contentElement.style.marginTop = "0";
  contentElement.style.marginRight = "0";
  contentElement.style.marginBottom = "0";
  contentElement.style.marginLeft = "0";
  contentElement.style.font = sourceStyle.font;
  contentElement.style.lineHeight = sourceStyle.lineHeight;
  contentElement.style.letterSpacing = sourceStyle.letterSpacing;
  contentElement.style.color = sourceStyle.color;
  contentElement.style.textAlign = sourceStyle.textAlign;
  contentElement.style.fontKerning = sourceStyle.fontKerning;
  contentElement.style.fontVariationSettings = sourceStyle.fontVariationSettings;
  contentElement.style.textTransform = sourceStyle.textTransform;
  contentElement.style.wordBreak = sourceStyle.wordBreak;
  contentElement.style.overflowWrap = sourceStyle.overflowWrap;
}

function applyListItemPresentation(listElement, sourceElement) {
  if (!listElement || !sourceElement) {
    return;
  }

  const sourceListStyle = window.getComputedStyle(sourceElement);
  listElement.style.listStyleType = sourceListStyle.listStyleType;
  listElement.style.listStylePosition = sourceListStyle.listStylePosition;

  const sourceItems = Array.from(sourceElement.querySelectorAll(":scope > li"));
  const translatedItems = Array.from(listElement.querySelectorAll(":scope > li"));

  translatedItems.forEach((item, index) => {
    const sourceItem = sourceItems[index] || sourceItems[0];
    const sourceStyle = sourceItem ? window.getComputedStyle(sourceItem) : sourceListStyle;
    item.style.margin = "0";
    item.style.font = sourceStyle.font;
    item.style.lineHeight = sourceStyle.lineHeight;
    item.style.letterSpacing = sourceStyle.letterSpacing;
    item.style.color = sourceStyle.color;
  });
}

function createTranslationPanel(element) {
  const panel = document.createElement("div");
  panel.className = "inline-translate-panel";
  panel.dataset.sourceId = ensureSourceId(element);
  panel.dataset.state = "loading";
  applyPanelSpacing(panel, element);
  renderTranslationPanel(panel, element, "loading", "正在调用本地模型...");
  element.insertAdjacentElement("afterend", panel);
  return panel;
}

function getTranslationPanel(element) {
  const next = element.nextElementSibling;
  if (next?.classList.contains("inline-translate-panel")) {
    return next;
  }
  return null;
}

function getListItemPanels(listElement) {
  return Array.from(listElement.querySelectorAll(":scope > li > .inline-translate-list-item-panel"));
}

function renderListItemPanel(panel, listElement, listItem, translation, state) {
  const contentTag = listItem.tagName.toLowerCase() === "li" ? "div" : listItem.tagName.toLowerCase();
  const contentClasses = listItem.className ? ` ${escapeHtml(listItem.className)}` : "";

  panel.dataset.state = state;
  panel.innerHTML = [
    '<div class="inline-translate-shell inline-translate-list-item-shell">',
    '<span class="inline-translate-divider" aria-hidden="true"></span>',
    '<div class="inline-translate-body">',
    `<${contentTag} class="inline-translate-content inline-translate-list-item-content${contentClasses}">${escapeHtml(String(translation ?? ""))}</${contentTag}>`,
    "</div>",
    "</div>"
  ].join("");

  const shell = panel.querySelector(".inline-translate-shell");
  if (shell) {
    shell.style.display = "block";
    shell.style.width = "100%";
    shell.style.maxWidth = "none";
    shell.style.minWidth = "0";
    shell.style.margin = "0";
    shell.style.padding = "0";
    shell.style.textAlign = window.getComputedStyle(listItem).textAlign;
  }

  const contentElement = panel.querySelector(".inline-translate-content");
  if (contentElement) {
    applyContentPresentation(contentElement, listItem);
  }

  panel.dataset.sourceId = ensureSourceId(listElement);
}

function showListTranslation(listElement, translation) {
  const items = Array.from(listElement.querySelectorAll(":scope > li"));
  const translatedItems = Array.isArray(translation?.items) ? translation.items : [];

  removeInlineListPanels(listElement);
  removeOuterPanel(listElement);

  items.forEach((item, index) => {
    const itemPanel = document.createElement("div");
    itemPanel.className = "inline-translate-panel inline-translate-list-item-panel";
    renderListItemPanel(itemPanel, listElement, item, translatedItems[index] || "", "done");
    item.appendChild(itemPanel);
  });

  listElement.dataset.inlineTranslateExpanded = "true";
  listElement.dataset.inlineTranslateState = "done";
  updateButtonPosition(listElement);
}

function removeOuterPanel(element) {
  const panel = getTranslationPanel(element);
  if (panel) {
    panel.remove();
  }
}

function removeInlineListPanels(listElement) {
  getListItemPanels(listElement).forEach((panel) => panel.remove());
}

function hasInlineListPanels(listElement) {
  return getListItemPanels(listElement).length > 0;
}

function showTranslation(element, translation) {
  if (isListElement(element) && translation && typeof translation === "object" && translation.kind === "list") {
    showListTranslation(element, translation);
    return;
  }

  let panel = getTranslationPanel(element);
  if (!panel) {
    panel = createTranslationPanel(element);
  }

  renderTranslationPanel(panel, element, "done", translation);
  element.dataset.inlineTranslateExpanded = "true";
  element.dataset.inlineTranslateState = "done";
  updateButtonPosition(element);
}

function showTranslationError(element, message) {
  let panel = getTranslationPanel(element);
  if (!panel) {
    panel = createTranslationPanel(element);
  }

  renderTranslationPanel(panel, element, "error", message);
  element.dataset.inlineTranslateExpanded = "true";
  element.dataset.inlineTranslateState = "error";
  updateButtonPosition(element);
}

function renderTranslationPanel(panel, sourceElement, state, content) {
  const contentTag = state === "done" ? sourceElement.tagName.toLowerCase() : "div";
  const contentClasses = sourceElement.className ? ` ${escapeHtml(sourceElement.className)}` : "";
  const contentMarkup = renderTranslationContent(sourceElement, contentTag, contentClasses, content);

  panel.dataset.state = state;
  panel.innerHTML = [
    '<div class="inline-translate-shell">',
    '<span class="inline-translate-divider" aria-hidden="true"></span>',
    '<div class="inline-translate-body">',
    contentMarkup,
    "</div>",
    "</div>"
  ].join("");

  const shell = panel.querySelector(".inline-translate-shell");
  if (shell) {
    applyShellLayout(shell, sourceElement);
  }

  const contentElement = panel.querySelector(".inline-translate-content");
  if (contentElement) {
    applyContentPresentation(contentElement, sourceElement);
    if (contentElement.matches("ul, ol")) {
      applyListItemPresentation(contentElement, sourceElement);
    }
  }
}

function renderTranslationContent(sourceElement, contentTag, contentClasses, content) {
  if (content && typeof content === "object" && content.kind === "list") {
    const sourceItems = Array.from(sourceElement.querySelectorAll(":scope > li"));
    const listItems = content.items.map((item, index) => {
      const sourceClassName = sourceItems[index]?.className ? ` ${escapeHtml(sourceItems[index].className)}` : "";
      return `<li class="inline-translate-list-item${sourceClassName}">${escapeHtml(item)}</li>`;
    }).join("");

    return `<${contentTag} class="inline-translate-content inline-translate-list${contentClasses}">${listItems}</${contentTag}>`;
  }

  return `<${contentTag} class="inline-translate-content${contentClasses}">${escapeHtml(String(content ?? ""))}</${contentTag}>`;
}

function describeTranslateFailure(message) {
  const rawMessage = message || "Unknown translation error";

  if (rawMessage.includes("Unable to create translator for the given source and target language")) {
    return "Chrome exposed the Translator API, but Translator.create() failed for the current language pair. Please reopen the popup and check whether Translator API can actually enter Ready.";
  }

  if (rawMessage.includes("Requires a user gesture")) {
    return "This translation request must be triggered from a direct user click while the Translator API is preparing resources. Please prepare the Translator API in the popup first.";
  }

  return rawMessage;
}

function collapseTranslation(element) {
  if (isListElement(element)) {
    removeInlineListPanels(element);
    removeOuterPanel(element);
  } else {
    removeOuterPanel(element);
  }
  element.dataset.inlineTranslateExpanded = "false";
  element.dataset.inlineTranslateState = "idle";
  updateButtonPosition(element);
}

function escapeHtml(text) {
  return text
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function requestBridge(type, payload = {}) {
  return new Promise((resolve, reject) => {
    const requestId = crypto.randomUUID();

    function onMessage(event) {
      if (event.source !== window || event.data?.source !== BRIDGE_SOURCE || event.data?.requestId !== requestId) {
        return;
      }

      window.removeEventListener("message", onMessage);

      if (event.data.ok) {
        resolve(event.data.payload);
      } else {
        reject(new Error(event.data.error || "Unknown translation error"));
      }
    }

    window.addEventListener("message", onMessage);
    window.postMessage(
      {
        source: "inline-translate-content",
        type,
        requestId,
        payload
      },
      "*"
    );
  });
}

function isListElement(element) {
  return element.matches?.("ul, ol");
}

function buildTranslationInput(element) {
  if (!isListElement(element)) {
    return {
      kind: "text",
      text: extractText(element)
    };
  }

  const items = Array.from(element.querySelectorAll(":scope > li"))
    .map((item) => extractText(item))
    .filter(Boolean);

  return {
    kind: "list",
    text: items.map((item, index) => `[[ITEM_${index + 1}]] ${item}`).join("\n"),
    itemCount: items.length
  };
}

function parseTranslatedList(text, itemCount) {
  const markerRegex = /\[\[\s*item_(\d+)\s*\]\]\s*/gi;
  const matches = Array.from(text.matchAll(markerRegex));

  if (matches.length === itemCount) {
    const items = matches.map((match, index) => {
      const start = match.index + match[0].length;
      const end = index + 1 < matches.length ? matches[index + 1].index : text.length;
      return text.slice(start, end).trim();
    }).filter(Boolean);

    if (items.length === itemCount) {
      return items;
    }
  }

  const lines = text.split(/\n+/).map((line) => line.trim()).filter(Boolean);
  if (lines.length === itemCount) {
    return lines;
  }

  return [text.trim()].filter(Boolean);
}

function normalizeTranslationResult(input, result) {
  if (input.kind !== "list") {
    return result.translation;
  }

  return {
    kind: "list",
    items: parseTranslatedList(result.translation, input.itemCount)
  };
}

function isInteractiveNode(target) {
  return target instanceof Element && Boolean(
    target.closest([
      "a",
      "button",
      "input",
      "textarea",
      "select",
      "summary",
      "label",
      "[role='button']",
      "[role='link']",
      "[contenteditable='true']",
      ".inline-translate-button"
    ].join(","))
  );
}

async function translateElement(element, options = {}) {
  if (isCurrentHostBlocked()) {
    hideButton();
    return;
  }

  if (!translatorIsReady()) {
    showTranslationError(element, "本地翻译能力尚未准备好，请先在插件弹窗中下载并准备语言包。");
    return;
  }

  const { toggle = true } = options;

  if (!elementIsEligible(element)) {
    return;
  }

  const existing = getTranslationPanel(element);
  const listExpanded = isListElement(element) && hasInlineListPanels(element);
  if (toggle && (existing || listExpanded) && element.dataset.inlineTranslateExpanded === "true") {
    updateButtonPosition(element);
    return;
  }

  const cachedTranslation = INLINE_TRANSLATE_STATE.translationCache.get(element);
  if (cachedTranslation) {
    showTranslation(element, cachedTranslation);
    return;
  }

  const input = buildTranslationInput(element);
  const panel = existing || createTranslationPanel(element);
  renderTranslationPanel(panel, element, "loading", "正在调用本地模型...");
  element.dataset.inlineTranslateState = "loading";
  element.dataset.inlineTranslateExpanded = "true";
  updateButtonPosition(element);

  try {
    const result = await requestBridge("translate", {
      text: input.text,
      sourceLanguage: INLINE_TRANSLATE_STATE.config.sourceLanguage,
      targetLanguage: INLINE_TRANSLATE_STATE.config.targetLanguage
    });
    const normalizedTranslation = normalizeTranslationResult(input, result);
    INLINE_TRANSLATE_STATE.translationCache.set(element, normalizedTranslation);
    showTranslation(element, normalizedTranslation);
  } catch (error) {
    const guidance = [
      describeTranslateFailure(error.message),
      "请确认当前 Chrome 版本支持 Translator API，且本地模型已可下载。"
    ].join(" ");
    showTranslationError(element, guidance);
  }
}

async function translateAllVisible() {
  if (isCurrentHostBlocked()) {
    return { count: 0, blocked: true };
  }

  const selector = getCombinedSelectors();
  const candidates = Array.from(document.querySelectorAll(selector)).filter(elementIsEligible);
  if (candidates.length === 0) {
    return { count: 0 };
  }

  let translatedCount = 0;
  for (const element of candidates) {
    await translateElement(element, { toggle: false });
    translatedCount += 1;
  }

  return { count: translatedCount };
}

function collapseAll() {
  const panels = document.querySelectorAll(".inline-translate-panel");
  panels.forEach((panel) => panel.remove());

  document.querySelectorAll("[data-inline-translate-expanded]").forEach((element) => {
    element.dataset.inlineTranslateExpanded = "false";
    element.dataset.inlineTranslateState = "idle";
  });

  if (INLINE_TRANSLATE_STATE.hoveredElement) {
    updateButtonPosition(INLINE_TRANSLATE_STATE.hoveredElement);
  }
}

async function onTranslateButtonClick(event) {
  event.preventDefault();
  event.stopPropagation();

  const element = INLINE_TRANSLATE_STATE.hoveredElement;
  if (!element) {
    return;
  }

  setButtonBusy(true, "处理中");
  await translateElement(element);
  setButtonBusy(false, "翻译");
}

function handlePointerMove(event) {
  if (!translationTriggersEnabled()) {
    hideButton();
    return;
  }

  const hovered = findEligibleElement(event.target);

  if (!hovered) {
    if (!INLINE_TRANSLATE_STATE.button?.matches(":hover")) {
      hideButton();
    }
    return;
  }

  INLINE_TRANSLATE_STATE.hoveredElement = hovered;
  updateButtonPosition(hovered);
}

function bindEvents() {
  document.addEventListener("pointermove", handlePointerMove, { passive: true });
  window.addEventListener("scroll", () => {
    if (INLINE_TRANSLATE_STATE.hoveredElement) {
      updateButtonPosition(INLINE_TRANSLATE_STATE.hoveredElement);
    }
  }, { passive: true });

  INLINE_TRANSLATE_STATE.button.addEventListener("mouseleave", () => {
    if (!INLINE_TRANSLATE_STATE.hoveredElement?.matches(":hover")) {
      hideButton();
    }
  });

  document.addEventListener("click", (event) => {
    const target = event.target instanceof Element ? event.target : null;
    const translationPanel = target?.closest(".inline-translate-panel");

    if (translationPanel) {
      const sourceElement = getSourceElementById(translationPanel.dataset.sourceId);
      if (!sourceElement) {
        return;
      }

      event.preventDefault();
      event.stopPropagation();
      collapseTranslation(sourceElement);
      return;
    }

    if (isInteractiveNode(target)) {
      return;
    }

    const sourceElement = findEligibleElement(target);
    if (!sourceElement) {
      return;
    }

    translateElement(sourceElement);
  });

  chrome.storage.onChanged.addListener((changes, areaName) => {
    if (areaName !== "sync") {
      return;
    }

    if (changes[RUNTIME_KEY]) {
      INLINE_TRANSLATE_STATE.runtime = changes[RUNTIME_KEY].newValue || null;
    }

    if (changes[STORAGE_KEY] || changes[RUNTIME_KEY]) {
      void applyTranslationGate();
    }
  });

  chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
    if (message?.type === "INLINE_TRANSLATE_TRANSLATE_ALL") {
      translateAllVisible()
        .then((result) => sendResponse({ ok: true, ...result }))
        .catch((error) => sendResponse({ ok: false, error: error.message }));
      return true;
    }

    if (message?.type === "INLINE_TRANSLATE_COLLAPSE_ALL") {
      collapseAll();
      sendResponse({ ok: true });
    }

    if (message?.type === "INLINE_TRANSLATE_APPLY_CONFIG") {
      applyTranslationGate()
        .then(() => sendResponse({ ok: true, blocked: isCurrentHostBlocked() }))
        .catch((error) => sendResponse({ ok: false, error: error.message }));
      return true;
    }

    if (message?.type === "INLINE_TRANSLATE_STATUS") {
      requestBridge("status", {
        sourceLanguage: INLINE_TRANSLATE_STATE.config.sourceLanguage,
        targetLanguage: INLINE_TRANSLATE_STATE.config.targetLanguage
      })
        .then((payload) => sendResponse({ ok: true, payload }))
        .catch((error) => sendResponse({ ok: false, error: error.message }));
      return true;
    }

    return false;
  });
}

async function init() {
  await loadConfig();
  createButton();
  bindEvents();
  INLINE_TRANSLATE_STATE.ready = true;
}

init().catch((error) => {
  console.error("[Inline Translate] Failed to initialize", error);
});
