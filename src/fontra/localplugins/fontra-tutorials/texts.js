import { loadTranslator } from "../_shared/translate.js";

export const { translate, translateDocument } = await loadTranslator(import.meta.url);
