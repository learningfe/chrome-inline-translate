const STORAGE_KEY = "inlineTranslateConfig";
const RUNTIME_KEY = "inlineTranslateRuntime";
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

const LANGUAGE_OPTIONS = [
  { value: "auto", label: "自动识别" },
  { value: "en", label: "English" },
  { value: "zh", label: "Chinese" },
  { value: "ja", label: "日本語" },
  { value: "ko", label: "한국어" },
  { value: "fr", label: "Français" },
  { value: "de", label: "Deutsch" },
  { value: "es", label: "Español" },
  { value: "pt", label: "Português" },
  { value: "ru", label: "Русский" }
];

const DEFAULT_CONFIG = {
  sourceLanguage: "auto",
  targetLanguage: inferPreferredTargetLanguage()
};

let currentConfig = null;
let currentRuntime = null;
let currentAvailability = null;

function normalizeLanguageCode(language) {
  if (!language || language === "auto") {
    return language;
  }

  const canonical = String(language).trim().toLowerCase();
  if (NORMALIZED_LANGUAGE_MAP[canonical]) {
    return NORMALIZED_LANGUAGE_MAP[canonical];
  }

  const base = canonical.split("-")[0];
  const supported = LANGUAGE_OPTIONS.map((item) => item.value).filter((value) => value !== "auto");
  return supported.includes(base) ? base : canonical;
}

function normalizeConfig(config) {
  return {
    ...config,
    sourceLanguage: normalizeLanguageCode(config?.sourceLanguage) || "auto",
    targetLanguage: normalizeLanguageCode(config?.targetLanguage) || "zh"
  };
}

function inferPreferredTargetLanguage() {
  const candidates = [
    ...(navigator.languages || []),
    navigator.language,
    chrome.i18n?.getUILanguage?.()
  ].filter(Boolean);

  const supported = LANGUAGE_OPTIONS.map((item) => item.value);
  for (const lang of candidates) {
    const normalized = normalizeLanguageCode(lang);
    if (supported.includes(normalized)) {
      return normalized;
    }
  }

  return "zh";
}

function pairKey(sourceLanguage, targetLanguage) {
  return `${sourceLanguage}__${targetLanguage}`;
}

function $(id) {
  return document.getElementById(id);
}

function setStatus(text) {
  $("statusText").textContent = text;
}

function setProgress(progress) {
  const normalized = Math.max(0, Math.min(1, progress || 0));
  $("progressFill").style.width = `${normalized * 100}%`;
  $("progressText").textContent = `${Math.round(normalized * 100)}%`;
}

function setBadge(id, kind, text) {
  const node = $(id);
  node.className = `badge ${kind}`;
  node.textContent = text;
}

function setDownloadUi({ visible, buttonText = "准备能力", disabled = false }) {
  $("downloadSection").hidden = !visible;
  $("prepareModel").textContent = buttonText;
  $("prepareModel").disabled = disabled;
}

function describeTranslatorError(error) {
  const rawMessage = error?.message || String(error || "Unknown error");

  if (rawMessage.includes("Requires a user gesture")) {
    return "Translator.create() requires a direct user gesture when resources are not ready. Please click the prepare button directly in the popup.";
  }

  if (rawMessage.includes("Unable to create translator for the given source and target language")) {
    return "Translator.create() failed for this language pair even after a direct click. This points to a Chrome-side Translator runtime issue in the current browser profile, not a page hover-button problem.";
  }

  return rawMessage;
}

function getSourceLanguageForTranslator(config) {
  return config.sourceLanguage === "auto" ? "en" : normalizeLanguageCode(config.sourceLanguage);
}

function populateSelect(id, options, value) {
  const select = $(id);
  select.innerHTML = options
    .map((option) => `<option value="${option.value}">${option.label}</option>`)
    .join("");
  select.value = value;
}

async function readStorage() {
  const result = await chrome.storage.sync.get([STORAGE_KEY, RUNTIME_KEY]);
  currentConfig = normalizeConfig({
    ...DEFAULT_CONFIG,
    ...(result[STORAGE_KEY] || {})
  });
  currentRuntime = result[RUNTIME_KEY] || {};
  return { config: currentConfig, runtime: currentRuntime };
}

async function saveConfig() {
  const nextConfig = normalizeConfig({
    ...currentConfig,
    sourceLanguage: $("sourceLanguage").value,
    targetLanguage: $("targetLanguage").value
  });

  currentConfig = nextConfig;
  await chrome.storage.sync.set({
    [STORAGE_KEY]: nextConfig,
    [RUNTIME_KEY]: {
      translator: {
        pairKey: pairKey(nextConfig.sourceLanguage, nextConfig.targetLanguage),
        status: "idle",
        progress: 0
      },
      detector: {
        status: nextConfig.sourceLanguage === "auto" ? "idle" : "not-needed"
      },
      updatedAt: Date.now()
    }
  });

  setStatus("语言设置已更新。");
}

async function updateRuntime(partialRuntime) {
  currentRuntime = {
    ...currentRuntime,
    ...partialRuntime,
    updatedAt: Date.now()
  };
  await chrome.storage.sync.set({ [RUNTIME_KEY]: currentRuntime });
}

async function getCurrentTab() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  return tab;
}

async function sendMessageToTab(message) {
  const tab = await getCurrentTab();
  if (!tab?.id) {
    throw new Error("未找到当前标签页。");
  }
  return chrome.tabs.sendMessage(tab.id, message);
}

function renderRuntime() {
  const translatorStatus = currentRuntime?.translator?.status || "idle";
  const detectorStatus = currentRuntime?.detector?.status || "idle";

  const translatorMap = {
    ready: ["ready", "Ready"],
    downloadable: ["waiting", "Downloadable"],
    downloading: ["waiting", "Downloading"],
    unavailable: ["error", "Unavailable"],
    unsupported: ["error", "Unsupported"],
    error: ["error", "Error"],
    idle: ["neutral", "Idle"]
  };

  const detectorMap = {
    ready: ["ready", "Ready"],
    "not-needed": ["neutral", "Not Used"],
    unsupported: ["error", "Unsupported"],
    error: ["error", "Error"],
    idle: ["neutral", "Idle"]
  };

  const [translatorKind, translatorText] = translatorMap[translatorStatus] || ["neutral", translatorStatus];
  const [detectorKind, detectorText] = detectorMap[detectorStatus] || ["neutral", detectorStatus];

  setBadge("translatorBadge", translatorKind, translatorText);
  setBadge("detectorBadge", detectorKind, detectorText);

  if (translatorStatus === "downloading") {
    setProgress(currentRuntime?.translator?.progress || 0);
    setDownloadUi({ visible: true, buttonText: "下载 Translator API 资源中", disabled: true });
  } else if (translatorStatus === "downloadable" || translatorStatus === "idle" || translatorStatus === "error") {
    setProgress(currentRuntime?.translator?.progress || 0);
    const buttonTextMap = {
      downloadable: "下载 Translator API 资源",
      idle: "初始化 Translator API",
      error: "重试下载 Translator API 资源"
    };
    setDownloadUi({
      visible: true,
      buttonText: buttonTextMap[translatorStatus] || "初始化 Translator API",
      disabled: false
    });
  } else {
    setDownloadUi({ visible: false });
  }
}

async function computeAvailability(config) {
  if (!("Translator" in window)) {
    return {
      translator: "unsupported",
      detector: config.sourceLanguage === "auto" ? ("LanguageDetector" in window ? "ready" : "unsupported") : "not-needed"
    };
  }

  const translator = await window.Translator.availability({
    sourceLanguage: getSourceLanguageForTranslator(config),
    targetLanguage: normalizeLanguageCode(config.targetLanguage)
  });

  const detector = config.sourceLanguage === "auto"
    ? (("LanguageDetector" in window) ? "ready" : "unsupported")
    : "not-needed";

  return { translator, detector };
}

async function inspectAvailability() {
  const { translator, detector } = await computeAvailability(currentConfig);
  currentAvailability = { translator, detector };

  await updateRuntime({
    translator: {
      pairKey: pairKey(currentConfig.sourceLanguage, currentConfig.targetLanguage),
      status: translator === "available" ? "ready" : translator,
      progress: translator === "available" ? 1 : currentRuntime?.translator?.progress || 0
    },
    detector: {
      status: detector
    }
  });

  if (translator === "available" && detector !== "unsupported") {
    setStatus("Translator API is ready. 页面中的悬浮翻译按钮会显示。");
  } else if (translator === "downloadable") {
    setStatus("Translator API is downloadable. 需要先准备当前语言对的本地翻译资源。");
  } else if (translator === "downloading") {
    setStatus("Translator API resources are downloading.");
  } else if (translator === "unsupported") {
    setStatus("Current Chrome build does not support the Translator API.");
  } else if (translator === "unavailable") {
    setStatus("This source/target language pair is unavailable in the Translator API.");
  }

  renderRuntime();
}

async function prepareModel() {
  $("prepareModel").disabled = true;
  setStatus("Preparing Translator API resources...");

  const nextRuntime = {
    translator: {
      pairKey: pairKey(currentConfig.sourceLanguage, currentConfig.targetLanguage),
      status: "downloading",
      progress: 0
    }
  };
  currentRuntime = {
    ...currentRuntime,
    ...nextRuntime,
    updatedAt: Date.now()
  };
  renderRuntime();
  void chrome.storage.sync.set({ [RUNTIME_KEY]: currentRuntime });

  try {
    const translator = await window.Translator.create({
      sourceLanguage: getSourceLanguageForTranslator(currentConfig),
      targetLanguage: normalizeLanguageCode(currentConfig.targetLanguage),
      monitor(monitor) {
        monitor.addEventListener("downloadprogress", async (event) => {
          await updateRuntime({
            translator: {
              pairKey: pairKey(currentConfig.sourceLanguage, currentConfig.targetLanguage),
              status: "downloading",
              progress: event.loaded
            }
          });
          renderRuntime();
        });
      }
    });

    await translator.ready;

    await updateRuntime({
      translator: {
        pairKey: pairKey(currentConfig.sourceLanguage, currentConfig.targetLanguage),
        status: "ready",
        progress: 1
      },
      detector: {
        status: currentConfig.sourceLanguage === "auto" ? (("LanguageDetector" in window) ? "ready" : "unsupported") : "not-needed"
      }
    });
    setStatus("Translator API resources are ready. 页面内翻译按钮已启用。");
  } catch (error) {
    const message = describeTranslatorError(error);
    await updateRuntime({
      translator: {
        pairKey: pairKey(currentConfig.sourceLanguage, currentConfig.targetLanguage),
        status: "error",
        progress: 0,
        message
      }
    });
    setStatus(message);
  } finally {
    renderRuntime();
    $("prepareModel").disabled = false;
  }
}

async function translateAll() {
  if (currentRuntime?.translator?.status !== "ready") {
    setStatus("请先准备好翻译能力。");
    return;
  }

  const response = await sendMessageToTab({ type: "INLINE_TRANSLATE_TRANSLATE_ALL" });
  if (!response?.ok) {
    setStatus(response?.error || "整页翻译失败。");
    return;
  }
  setStatus(response.count > 0 ? `已翻译 ${response.count} 段。` : "当前页没有命中可翻译文案。");
}

async function collapseAll() {
  await sendMessageToTab({ type: "INLINE_TRANSLATE_COLLAPSE_ALL" });
  setStatus("已收起当前页翻译。");
}

async function init() {
  await readStorage();

  const targetOptions = LANGUAGE_OPTIONS.filter((item) => item.value !== "auto");
  populateSelect("sourceLanguage", LANGUAGE_OPTIONS, currentConfig.sourceLanguage);
  populateSelect("targetLanguage", targetOptions, currentConfig.targetLanguage);

  $("prepareModel").addEventListener("click", prepareModel);
  $("translateAll").addEventListener("click", translateAll);
  $("collapseAll").addEventListener("click", collapseAll);
  $("openOptions").addEventListener("click", () => chrome.runtime.openOptionsPage());
  $("sourceLanguage").addEventListener("change", async () => {
    await saveConfig();
    await inspectAvailability();
  });
  $("targetLanguage").addEventListener("change", async () => {
    await saveConfig();
    await inspectAvailability();
  });

  await inspectAvailability();
}

init().catch((error) => {
  setBadge("translatorBadge", "error", "失败");
  setBadge("detectorBadge", "error", "失败");
  setStatus(error.message || "弹窗初始化失败。");
});
