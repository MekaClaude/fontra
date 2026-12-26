// The library is one file without a server, so the English strings are bundled
// instead of loaded. This replaces fontra-core/src/localization.js.
import { strings } from "@fontra/core/assets/lang/en.js";

export const languages = [{ code: "en", langEn: "English", langLang: "English" }];
export const ensureLanguageHasLoaded = Promise.resolve();

export function translate(key, ...args) {
  return (strings[key] ?? key).replace(/%(\d+)/g, (match, i) => args[i] ?? match);
}

export const translatePlural = (key, quantity = 0) => translate(key, quantity);
