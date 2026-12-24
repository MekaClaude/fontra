export const GLYPH_CATEGORIES = [
  "uppercase",
  "lowercase",
  "other-letters",
  "numbers",
  "punctuation",
  "symbols",
  "marks",
  "other",
];

// `info` is an entry of the glyph data table, or undefined if the glyph is
// not in there.
export function categorizeGlyph(info) {
  switch (info?.category) {
    case "Letter":
      return info.case === "upper"
        ? "uppercase"
        : info.case === "lower"
          ? "lowercase"
          : "other-letters";
    case "Number":
      return "numbers";
    case "Punctuation":
      return "punctuation";
    case "Symbol":
      return "symbols";
    case "Mark":
      return "marks";
    default:
      return "other";
  }
}
