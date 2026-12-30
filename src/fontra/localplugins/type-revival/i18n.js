// i18n.js — the course speaks English and French. A text is written with
// L(english, french), next to each other, so that they stay the same.

export const L = (en, fr) => Object.freeze({ en, fr });

const NARROW = "\u202f"; // before ; ! ? and inside « »
const WIDE = "\u00a0"; // before :

/** French spacing and apostrophes, so that the texts can be typed plainly. */
export const typesetFrench = (text) =>
  text
    .replace(/'/g, "’")
    .replace(/« /g, `«${NARROW}`)
    .replace(/ (?=[;!?»])/g, NARROW)
    .replace(/ (?=:)/g, WIDE)
    .replace(/(\d) (?=\d{3}\b)/g, `$1${NARROW}`)
    .replace(/ (?=€|%(?!\d))/g, NARROW);

/** tr(L(…), value, …): the text in one language, with %0, %1 … filled in. */
export function makeTranslate(language) {
  const isFrench = String(language || "").startsWith("fr");
  const tr = (text, ...values) => {
    if (typeof text === "string") return text;
    const template = isFrench ? typesetFrench(text.fr) : text.en;
    return template.replace(/%(\d)/g, (match, index) =>
      index < values.length ? String(values[index]) : match
    );
  };
  /** A number with a decimal comma in French. */
  tr.number = (value, digits = 1) => {
    const text = value.toFixed(digits);
    return isFrench ? text.replace(".", ",") : text;
  };
  return tr;
}
