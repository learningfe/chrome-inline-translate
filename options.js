const STORAGE_KEY = "inlineTranslateConfig";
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

function setMessage(text, isError = false) {
  const node = document.getElementById("message");
  node.textContent = text;
  node.style.color = isError ? "#b91c1c" : "#9a3412";
}

async function loadEditor() {
  const stored = await chrome.storage.sync.get(STORAGE_KEY);
  const config = {
    ...DEFAULT_CONFIG,
    ...(stored[STORAGE_KEY] || {})
  };

  document.getElementById("configEditor").value = JSON.stringify(config, null, 2);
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

async function saveEditor() {
  try {
    const raw = document.getElementById("configEditor").value;
    const parsed = JSON.parse(raw);
    parsed.blockedHosts = normalizeBlockedHosts(parsed.blockedHosts);
    document.getElementById("configEditor").value = JSON.stringify(parsed, null, 2);
    await chrome.storage.sync.set({ [STORAGE_KEY]: parsed });
    setMessage("配置已保存，当前打开的页面会在下一次存储变更时自动刷新规则。");
  } catch (error) {
    setMessage(error.message || "JSON 解析失败。", true);
  }
}

async function resetEditor() {
  document.getElementById("configEditor").value = JSON.stringify(DEFAULT_CONFIG, null, 2);
  await chrome.storage.sync.set({ [STORAGE_KEY]: DEFAULT_CONFIG });
  setMessage("已恢复默认配置。");
}

document.getElementById("save").addEventListener("click", saveEditor);
document.getElementById("reset").addEventListener("click", resetEditor);
loadEditor().catch((error) => setMessage(error.message || "配置加载失败。", true));
