(function initInlineTranslateBridge() {
  const SOURCE = "inline-translate-bridge";
  const translatorCache = new Map();
  let detectorPromise = null;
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

  function cacheKey(sourceLanguage, targetLanguage) {
    return `${sourceLanguage}__${targetLanguage}`;
  }

  async function getTranslator(sourceLanguage, targetLanguage) {
    if (!("Translator" in window)) {
      throw new Error("当前 Chrome 不支持内置 Translator API。");
    }

    const normalizedSourceLanguage = normalizeLanguageCode(sourceLanguage);
    const normalizedTargetLanguage = normalizeLanguageCode(targetLanguage);

    const key = cacheKey(normalizedSourceLanguage, normalizedTargetLanguage);
    if (translatorCache.has(key)) {
      return translatorCache.get(key);
    }

    const availability = await window.Translator.availability({
      sourceLanguage: normalizedSourceLanguage,
      targetLanguage: normalizedTargetLanguage
    });

    if (availability === "unavailable") {
      throw new Error(`当前浏览器不支持 ${normalizedSourceLanguage} -> ${normalizedTargetLanguage} 的语言包。`);
    }

    const translator = await window.Translator.create({
      sourceLanguage: normalizedSourceLanguage,
      targetLanguage: normalizedTargetLanguage
    });

    if (translator.ready) {
      await translator.ready;
    }

    translatorCache.set(key, translator);
    return translator;
  }

  async function getDetector() {
    if (!("LanguageDetector" in window)) {
      throw new Error("当前 Chrome 不支持内置语言识别能力。");
    }

    if (!detectorPromise) {
      detectorPromise = window.LanguageDetector.create();
    }

    const detector = await detectorPromise;
    if (detector.ready) {
      await detector.ready;
    }
    return detector;
  }

  async function resolveSourceLanguage(payload) {
    if (payload.sourceLanguage && payload.sourceLanguage !== "auto") {
      return normalizeLanguageCode(payload.sourceLanguage);
    }

    const detector = await getDetector();
    const results = await detector.detect(payload.text);
    const best = Array.isArray(results) ? results[0] : null;

    if (!best?.detectedLanguage) {
      throw new Error("无法自动识别当前文案的语言。");
    }

    return normalizeLanguageCode(best.detectedLanguage);
  }

  async function handleTranslate(payload) {
    const sourceLanguage = await resolveSourceLanguage(payload);
    const translator = await getTranslator(sourceLanguage, normalizeLanguageCode(payload.targetLanguage));
    const translation = await translator.translate(payload.text);
    return { translation, sourceLanguage };
  }

  async function handleStatus(payload) {
    const translatorStatus = {
      supported: "Translator" in window,
      availability: "unsupported"
    };
    const detectorStatus = {
      supported: "LanguageDetector" in window,
      availability: "unsupported"
    };

    if (translatorStatus.supported) {
      translatorStatus.availability = await window.Translator.availability({
        sourceLanguage: payload.sourceLanguage === "auto" ? "en" : normalizeLanguageCode(payload.sourceLanguage),
        targetLanguage: normalizeLanguageCode(payload.targetLanguage)
      });
    }

    if (detectorStatus.supported && payload.sourceLanguage === "auto") {
      detectorStatus.availability = "available";
    }

    return {
      translator: translatorStatus,
      detector: detectorStatus
    };
  }

  window.addEventListener("message", async (event) => {
    if (event.source !== window || event.data?.source !== "inline-translate-content") {
      return;
    }

    const { type, requestId, payload } = event.data;

    try {
      let result;
      if (type === "translate") {
        result = await handleTranslate(payload);
      } else if (type === "status") {
        result = await handleStatus(payload);
      } else {
        throw new Error(`Unknown message type: ${type}`);
      }

      window.postMessage(
        {
          source: SOURCE,
          requestId,
          ok: true,
          payload: result
        },
        "*"
      );
    } catch (error) {
      window.postMessage(
        {
          source: SOURCE,
          requestId,
          ok: false,
          error: error instanceof Error ? error.message : String(error)
        },
        "*"
      );
    }
  });
})();
