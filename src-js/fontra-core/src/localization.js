import { ObservableController } from "./observable-object.ts";
import { formatString, setTranslatedTexts, translateText } from "./translate-text.js";

// Don't edit this block, see scripts/rebuild_languages.py
export const languages = [
  { code: "en", langEn: "English", langLang: "English", status: "done" },
  { code: "zh-CN", langEn: "Simplified Chinese", langLang: "简体中文", status: "beta" },
  {
    code: "zh-TW",
    langEn: "Traditional Chinese",
    langLang: "繁體中文",
    status: "beta",
  },
  { code: "ja", langEn: "Japanese", langLang: "日本語", status: "beta" },
  { code: "de", langEn: "German", langLang: "Deutsch", status: "wip" },
  { code: "nl", langEn: "Dutch", langLang: "Nederlands", status: "beta" },
  { code: "fr", langEn: "French", langLang: "Français", status: "beta" },
  { code: "it", langEn: "Italian", langLang: "Italiano", status: "wip" },
  {
    code: "es-ES",
    langEn: "Spanish (Spain)",
    langLang: "Español (España)",
    status: "beta",
  },
  {
    code: "es-419",
    langEn: "Spanish (Latin America)",
    langLang: "Español (Latinoamérica)",
    status: "beta",
  },
  {
    code: "pt-BR",
    langEn: "Portuguese (Brazil)",
    langLang: "Português (Brasil)",
    status: "beta",
  },
  {
    code: "pt-PT",
    langEn: "Portuguese (Portugal)",
    langLang: "Português (Portugal)",
    status: "beta",
  },
  {
    code: "nb",
    langEn: "Norwegian (bokmål)",
    langLang: "Norsk (bokmål)",
    status: "wip",
  },
  { code: "tl", langEn: "Filipino", langLang: "Tagalog", status: "beta" },
  { code: "ru", langEn: "Russian", langLang: "Русский", status: "beta" },
];

const debugTranslation = false;
let localizationData = {};
// The English strings, used as a fallback for keys a translation has not
// covered yet. Without this, a key that only exists in en.js renders as the
// raw key ("sidebar.sketch-layer-plugin") in every other language.
let fallbackData = {};

export const languageController = new ObservableController({ language: "en" });
languageController.synchronizeWithLocalStorage("fontra-language-");

let resolveLanguageHasLoaded;

/**
 * `ensureLanguageHasLoaded` is a promise that will be resolved once
 * the language file has been loaded.
 */
export const ensureLanguageHasLoaded = new Promise((resolve) => {
  resolveLanguageHasLoaded = resolve;
});

const importTimeStamp = Date.now(); /* for cache busting */

// The English strings are always loaded, whatever the active language is:
// they are the fallback for keys the active translation does not have. The
// import is started right away so it is ready by the time the UI renders.
const englishFallbackPromise = import(
  /*webpackIgnore: true*/ `/lang/en.js?t=${importTimeStamp}`
)
  .then((mod) => {
    fallbackData = mod.strings;
  })
  .catch((e) => {
    console.log("ERROR: could not load the English language strings", e);
  });

// Languages that also have translations for texts that are their own key, see
// translate-text.js
const textFiles = {
  fr: ["/lang/texts-fr.js", "/lang/texts-fr-guide.js", "/lang/texts-fr-advice.js"],
};

async function loadTexts(locale) {
  const texts = {};
  for (const path of textFiles[locale] || []) {
    try {
      const mod = await import(/*webpackIgnore: true*/ path + `?t=${importTimeStamp}`);
      Object.assign(texts, mod.texts);
    } catch (e) {
      console.log(`ERROR: could not load the texts in ${path}`, e);
    }
  }
  setTranslatedTexts(texts);
}

function languageChanged(locale) {
  // Do explicit .replace() because our cache busting mechanism is simplistic,
  // and backtick strings don't work.
  const translationsPath = "/lang/locale.js".replace("locale", locale);

  import(/*webpackIgnore: true*/ translationsPath + `?t=${importTimeStamp}`)
    .then(async (mod) => {
      localizationData = mod.strings;
      if (locale === "en") {
        fallbackData = mod.strings;
      }
      // Don't announce the language as loaded before the English fallback is
      // in place: the first render would otherwise show raw keys.
      await Promise.all([englishFallbackPromise, loadTexts(locale)]);
      resolveLanguageHasLoaded();
    })
    .catch((e) => {
      if (locale !== "en") {
        console.log(`ERROR: could not load language strings for locale "${locale}"`);
        // Fall back to english
        languageChanged("en");
      } else {
        // Couldn't load English locale strings, fall back to keys
        resolveLanguageHasLoaded();
      }
    });
}

languageController.addKeyListener("language", (event) => {
  languageChanged(languageController.model.language);
  // TODO: Implement a better way to localize the page
  // This method does not work perfectly on Chrome (and Edge maybe)
  window.location.reload(true);
});

languageChanged(languageController.model.language || "en");

/**
 * Translate the key to the corresponding value in the localizationData
 * @param {string} key - The key to translate
 * @param {...string} [args] - The arguments to replace in the translated value
 * @returns {string} The translated value
 */
export function translate(key, ...args) {
  const translation = getTranslation(key);

  if (typeof key !== "string" || debugTranslation) {
    return key;
  }

  if (translation === undefined) {
    // Not a key: a text
    return translateText(key, ...args);
  }

  return args.length > 0 ? formatString(translation, ...args) : translation;
}

/**
 * Look up a key in the active language, falling back to English for keys the
 * active translation does not cover.
 * @param {string} key
 * @returns {string|undefined}
 */
function getTranslation(key) {
  if (typeof key !== "string") {
    return undefined;
  }
  const translation = localizationData[key];
  if (translation !== undefined && translation !== null) {
    return translation;
  }
  const fallback = fallbackData[key];
  return fallback !== undefined && fallback !== null ? fallback : translation;
}

/**
 * Translate the key to the corresponding value in the localizationData, with pluralization
 * @param {string} key - The key to translate
 * @param {number} quantity - The argument to replace in the translated value
 * @returns {string} The translated value
 */
export function translatePlural(key, quantity = 0) {
  const translation = getTranslation(key);

  if (typeof key !== "string" || translation === undefined || debugTranslation) {
    return key;
  }

  const translationPlural = getTranslation(key + ".plural");

  if (translationPlural === undefined) {
    return formatString(translation, quantity);
  } else {
    return Math.abs(quantity) == 1
      ? formatString(translation, quantity)
      : formatString(translationPlural, quantity);
  }
}
