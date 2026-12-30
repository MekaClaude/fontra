import { translate } from "./texts.js";
// fea.js — small jobs on feature code as text. No DOM, no font.

// Must be the same as in fontra-core's auto-features.js: everything below
// this line is replaced when the app generates code from glyph names.
const AUTO_MARKERS = ["# Automatic Features", "# Automatic Code"];

const LANGUAGE_SYSTEM = /^[ \t]*languagesystem\s+(\S+)\s+(\S+)\s*;/;

const withoutComment = (line) => line.split("#", 1)[0];

/** The tags of the features that a piece of code defines, in order. */
export function featureTags(code) {
  const text = code
    .split(/\r\n|\r|\n/)
    .map(withoutComment)
    .join("\n");
  const tags = [
    ...text.matchAll(/\bfeature\s+([A-Za-z0-9]{4})\s*(?:useExtension\s*)?\{/g),
  ];
  return [...new Set(tags.map((match) => match[1]))];
}

/** How many choices "sub … from […]" offers inside the code. */
export function choiceCount(code) {
  const lists = [...code.matchAll(/\bfrom\s*\[([^\]]*)\]/g)];
  return Math.max(1, ...lists.map((match) => match[1].trim().split(/\s+/).length));
}

// The line of the top-level marker, or -1. A marker inside a feature block is
// the place for generated kerning, and is something else.
function findAutoMarker(lines) {
  let depth = 0;
  let legacy = -1;
  for (const [index, line] of lines.entries()) {
    const stripped = line.trim();
    if (depth === 0 && stripped === AUTO_MARKERS[0]) return index;
    if (depth === 0 && legacy < 0 && stripped === AUTO_MARKERS[1]) legacy = index;
    for (const char of withoutComment(line)) {
      if (char === "{") depth++;
      else if (char === "}") depth = Math.max(0, depth - 1);
    }
  }
  return legacy;
}

/**
 * Add a snippet to a font's feature code. Nothing that is there is changed:
 * the snippet goes at the end, but above the generated part, and its
 * languagesystem lines go to the top, where the grammar wants them.
 */
export function insertCode(existing, snippet, title) {
  const systems = [];
  const body = [];
  for (const line of snippet.split(/\r\n|\r|\n/)) {
    (LANGUAGE_SYSTEM.test(line) ? systems : body).push(line);
  }

  let lines = existing.trim() ? existing.split(/\r\n|\r|\n/) : [];
  const key = (line) => line.match(LANGUAGE_SYSTEM)?.slice(1).join(" ");
  const known = new Set(lines.map(key).filter(Boolean));
  const missing = systems.filter((line) => !known.has(key(line)));
  if (missing.length) {
    const last = lines.findLastIndex((line) => LANGUAGE_SYSTEM.test(line));
    lines = [...lines.slice(0, last + 1), ...missing, ...lines.slice(last + 1)];
  }

  const marker = findAutoMarker(lines);
  const before = (marker < 0 ? lines : lines.slice(0, marker)).join("\n").trimEnd();
  const after = marker < 0 ? "" : lines.slice(marker).join("\n").trimEnd();
  const added = `# ${title} (from the OpenType Features course)\n${body.join("\n").trim()}`;
  return [before, added, after].filter(Boolean).join("\n\n") + "\n";
}

/** "Line 3" and a plain explanation for a message of the compiler. */
export function explainMessage(message, code) {
  const [from, to] = message.span || [0, 0];
  const line = code.slice(0, from).split("\n").length;
  const found = code.slice(from, to).trim();
  const text = message.text || "";
  let hint = "";
  if (/known glyph or a range/i.test(text)) {
    hint = translate(
      "A range only works when every glyph in it exists. List the ones you have."
    );
  } else if (/glyph not in font/i.test(text)) {
    hint = translate(
      "There is no glyph called “%0”. Check the spelling, or make the glyph first.",
      found
    );
  } else if (/expected ';'/i.test(text)) {
    hint = translate(
      "A sentence is not finished. Put a semicolon at the end of the line before this place."
    );
  } else if (/expected tag/i.test(text)) {
    hint = translate(
      "The tag after the closing bracket must be the same as the one after “feature”."
    );
  } else if (/undefined|not defined/i.test(text)) {
    hint = translate(
      "“%0” is used here, but nothing above this line defines it.",
      found
    );
  } else if (/length|same number|count/i.test(text)) {
    hint = translate("The two lists do not have the same number of glyphs.");
  }
  return { line, text, hint, isError: message.level !== "warning" };
}

/** Is this message about a glyph, or a range of glyphs, that does not exist? */
export const isMissingGlyph = ({ text }) =>
  /glyph not in font|known glyph or a range/i.test(text);

/** The glyphs the code asks for and the font does not have. */
export function missingGlyphs(messages, code) {
  return [
    ...new Set(
      messages
        .filter(isMissingGlyph)
        .map((message) => code.slice(...message.span).trim())
        .filter(Boolean)
    ),
  ];
}

const SUFFIX_TAGS = {
  sc: "smcp",
  osf: "onum",
  lf: "lnum",
  tf: "tnum",
  prop: "pnum",
};
const PLAIN_SUFFIX =
  /^(smcp|c2sc|onum|lnum|tnum|pnum|frac|numr|dnom|sups|subs|ordn|case|zero|salt|dlig|liga|ss\d\d|cv\d\d)$/;

/** The features that glyph names promise: Map of tag to glyph names. */
export function promisedFeatures(glyphNames) {
  const names = new Set(glyphNames);
  const promised = new Map();
  for (const name of [...names].sort()) {
    if (/^[._]/.test(name)) continue;
    const dot = name.lastIndexOf(".");
    const base = dot < 0 ? name : name.slice(0, dot);
    const suffix = dot < 0 ? "" : name.slice(dot + 1);
    const parts = base.split("_");
    let tag = null;
    if (
      parts.length > 1 &&
      ["", "liga", "dlig"].includes(suffix) &&
      parts.every((part) => names.has(part))
    ) {
      tag = suffix || "liga";
    } else if (dot > 0 && names.has(base)) {
      tag =
        suffix === "sc" && /^[A-Z]$/.test(base)
          ? "c2sc"
          : Object.hasOwn(SUFFIX_TAGS, suffix)
            ? SUFFIX_TAGS[suffix]
            : PLAIN_SUFFIX.test(suffix)
              ? suffix
              : null;
    }
    if (tag) promised.set(tag, [...(promised.get(tag) || []), name]);
  }
  return promised;
}
