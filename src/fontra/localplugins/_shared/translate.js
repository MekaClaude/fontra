// The texts of the plug-ins in the language of the app.
//
// Plug-ins load via a native dynamic import, so the `translate` function of the
// app (`@fontra/core/localization.js`) cannot be imported. Here, the English text
// itself is the key. A plug-in keeps its texts in English in its own code:
//
//   import { translate } from "./texts.js";
//   translate("Saved “%0”.", name)
//
// and lists the translations in `lang/<language>.js`, English first:
//
//   export const texts = { "Saved “%0”.": "« %0 » enregistré." };
//
// A text without a translation is shown in English.

// The languages that the plug-ins have been translated into
const PLUGIN_LANGUAGES = ["fr"];

export function getLanguage() {
  let language;
  try {
    language = globalThis.localStorage.getItem("fontra-language-language");
  } catch {
    // No storage, in tests for example
  }
  // Depending on when it was stored, the value has quotes around it, or not
  return language?.replaceAll('"', "") || "en";
}

export function makeTranslator(texts) {
  // Own properties only: "constructor" is not a translation
  const lookUp = (text) => (Object.hasOwn(texts, text) ? texts[text] : text);

  const translate = (text, ...args) =>
    lookUp(text).replace(/%\d+/g, (match) => {
      const index = Number(match.slice(1));
      return index < args.length ? String(args[index]) : match;
    });

  // For the documents of the courses: a copy with every known text translated.
  // Everything else in it, such as ids and code, stays as it is.
  const translateDocument = (value) => {
    if (typeof value === "string") {
      return lookUp(value);
    }
    if (Array.isArray(value)) {
      return value.map(translateDocument);
    }
    if (value && Object.getPrototypeOf(value) === Object.prototype) {
      return Object.fromEntries(
        Object.entries(value).map(([key, item]) => [key, translateDocument(item)])
      );
    }
    return value;
  };

  return { translate, translateDocument };
}

// `textsURL` is the `import.meta.url` of the plug-in's own `texts.js`
export async function loadTranslator(textsURL, language = getLanguage()) {
  let texts = {};
  if (PLUGIN_LANGUAGES.includes(language)) {
    try {
      ({ texts } = await import(new URL(`./lang/${language}.js`, textsURL).href));
    } catch (error) {
      console.error(`Could not load the plug-in texts in "${language}"`, error);
    }
  }
  return makeTranslator(texts);
}
