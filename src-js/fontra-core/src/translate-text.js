// Translate a text whose key is the English text itself.
//
// Use it for texts that have no key in `assets/lang/en.js`: long texts such as the
// Feature Guide, and texts of modules that also run without the app, in the tests
// for example. A text without a translation is shown in English.
//
//   translateText("Glyph “%0” is locked.", glyphName)
//
// The translations are in `assets/lang/texts-<language>*.js`, `localization.js`
// loads them. The plug-ins do the same with `localplugins/_shared/translate.js`.
//
// Call it when the text is shown, not when a module loads: the translations may not
// be there yet.

let translatedTexts = {};

export function setTranslatedTexts(texts) {
  translatedTexts = texts;
}

export function formatString(template, ...args) {
  return template.replace(/%\d+/g, (match) => {
    const index = parseInt(match.substring(1), 10);
    return index < args.length ? String(args[index]) : match;
  });
}

export function translateText(text, ...args) {
  // Own properties only: "constructor" is not a translation
  const translation = Object.hasOwn(translatedTexts, text)
    ? translatedTexts[text]
    : text;
  return args.length ? formatString(translation, ...args) : translation;
}

/** A copy of a document (arrays, objects, texts) with every known text translated. */
export function translateDocument(value) {
  if (typeof value === "string") {
    return translateText(value);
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
}
