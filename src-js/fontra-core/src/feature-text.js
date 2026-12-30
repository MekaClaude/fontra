// Read and change OpenType feature code as text. No DOM, no font, no compiler.
//
// The Feature Builder uses this to put a feature in its place, and to read back the
// simple rules it understands. Code that it doesn't understand is never touched.

import { findAutoFeatureMarkerIndex } from "./auto-features.js";

// Rules run from the top of the code to the bottom, whichever features are on. So
// small capitals come before ligatures: "fi" in small capitals must not become f_i.
const FEATURE_ORDER = [
  "aalt",
  "ccmp",
  "locl",
  "numr",
  "dnom",
  "frac",
  "ordn",
  "sups",
  "subs",
  "sinf",
  "c2sc",
  "smcp",
  "c2pc",
  "pcap",
  "case",
  "lnum",
  "onum",
  "pnum",
  "tnum",
  "zero",
  "titl",
  "calt",
  "swsh",
  "cswh",
  "salt",
  "ss",
  "cv",
  "rlig",
  "clig",
  "liga",
  "dlig",
  "hlig",
];

const NAME = String.raw`\\?[A-Za-z_][A-Za-z0-9_.:+\-]*`;
const LANGUAGE_SYSTEM = /^[ \t]*languagesystem\s+(\S+)\s+([^\s;]+)\s*;/;

function getFeatureRank(tag) {
  const rank = FEATURE_ORDER.indexOf(/^(ss|cv)\d\d$/.test(tag) ? tag.slice(0, 2) : tag);
  return rank < 0 ? FEATURE_ORDER.length : rank;
}

// The same text with comments and strings blanked out, so that positions stay valid
export function maskCode(code) {
  return code.replace(/#[^\r\n]*|"[^"]*"/g, (match) =>
    match.replace(/[^\r\n]/g, match[0] === "#" ? " " : "_")
  );
}

// Where the part starts that "Generate from glyph names" replaces
function getGeneratedStart(code) {
  const lines = code.split("\n");
  const index = findAutoFeatureMarkerIndex(lines);
  return index < 0 ? code.length : lines.slice(0, index).join("\n").length + !!index;
}

// All feature blocks, as { tag, from, to, bodyFrom, bodyTo, isGenerated }
export function findFeatureBlocks(code) {
  const masked = maskCode(code);
  const generatedStart = getGeneratedStart(code);
  const blocks = [];
  const regex = /\bfeature\s+([A-Za-z0-9]{4})\s*(?:useExtension\s*)?\{/g;
  let match;
  while ((match = regex.exec(masked))) {
    const bodyFrom = regex.lastIndex;
    let position = bodyFrom;
    for (let depth = 1; position < masked.length; position++) {
      depth += { "{": 1, "}": -1 }[masked[position]] ?? 0;
      if (!depth) {
        break;
      }
    }
    const end = /^\}\s*[A-Za-z0-9]{0,4}\s*;?/.exec(masked.slice(position));
    const to = position + (end?.[0].length ?? 0);
    blocks.push({
      tag: match[1],
      from: match.index,
      to,
      bodyFrom,
      bodyTo: position,
      isGenerated: match.index >= generatedStart,
    });
    regex.lastIndex = Math.max(to, bodyFrom);
  }
  return blocks;
}

export const getFeatureTags = (code) => [
  ...new Set(findFeatureBlocks(code).map(({ tag }) => tag)),
];

const cleanName = (name) => name.replace(/^\\/, "");
const splitNames = (text) => text.trim().split(/\s+/).filter(Boolean).map(cleanName);

const RULE = new RegExp(
  String.raw`^(?:sub|substitute)\s+(${NAME}(?:\s+${NAME})*)\s+by\s+(${NAME})$`
);
const CONTEXT_RULE = new RegExp(
  String.raw`^(?:sub|substitute)\s+(?:\[([^\]]+)\]\s+)?(${NAME})'\s+(?:\[([^\]]+)\]\s+)?by\s+(${NAME})$`
);

// Read the body of a feature, as { rules, name }, or null if there is anything in it
// that this can't write back in the same way.
// A rule is { from: [glyph names], to: glyph name }, and has `before` and `after` if
// it depends on the neighbors.
export function parseSimpleFeature(body) {
  let name = null;
  body = body.replace(
    /^\s*featureNames\s*\{\s*name\s+"([^"]*)"\s*;\s*\}\s*;/,
    (_, value) => {
      name = unescapeName(value);
      return "";
    }
  );
  if (body.includes("#")) {
    return null; // Somebody's notes would get lost
  }
  const rules = [];
  const statements = body.split(";").map((item) => item.trim());
  if (statements.pop()) {
    return null;
  }
  for (const statement of statements) {
    let match;
    if ((match = RULE.exec(statement))) {
      rules.push({ from: splitNames(match[1]), to: cleanName(match[2]) });
    } else if ((match = CONTEXT_RULE.exec(statement))) {
      const [before, after] = [match[1] ?? "", match[3] ?? ""];
      if (/[@']|\s-\s/.test(before + after)) {
        return null;
      }
      rules.push({
        from: [cleanName(match[2])],
        to: cleanName(match[4]),
        before: splitNames(before),
        after: splitNames(after),
      });
    } else {
      return null;
    }
  }
  return { rules, name };
}

// Names of stylistic sets: `"` and `\` have a meaning in the code, and characters
// outside ASCII are written as \ with four hexadecimal digits.
const escapeName = (name) =>
  name.replace(
    /["\\]|[^\x20-\x7e]/g,
    (char) => "\\" + char.charCodeAt(0).toString(16).padStart(4, "0")
  );

const unescapeName = (name) =>
  name.replace(/\\([0-9a-fA-F]{4})/g, (_, digits) =>
    String.fromCharCode(parseInt(digits, 16))
  );

export function formatRule({ from, to, before = [], after = [] }) {
  if (!before.length && !after.length) {
    return `sub ${from.join(" ")} by ${to};`;
  }
  const parts = [
    before.length ? `[${before.join(" ")}]` : "",
    `${from[0]}'`,
    after.length ? `[${after.join(" ")}]` : "",
  ];
  return `sub ${parts.filter(Boolean).join(" ")} by ${to};`;
}

export function formatFeature(tag, rules, name = null) {
  // The compiler takes the longest ligature first by itself. For people it's clearer
  // when the code has that order too.
  const sorted = rules
    .map((rule, index) => ({ rule, index }))
    .sort((a, b) => b.rule.from.length - a.rule.from.length || a.index - b.index);
  const lines = sorted.map(({ rule }) => `  ${formatRule(rule)}`);
  if (name) {
    lines.unshift("  featureNames {", `    name "${escapeName(name)}";`, "  };");
  }
  return `feature ${tag} {\n${lines.join("\n")}\n} ${tag};`;
}

// Put a feature in the code: in place of the one with the same tag, or else where it
// works best together with the others. `title` becomes a comment above a new one.
export function setFeature(code, tag, featureCode, title = null) {
  const blocks = findFeatureBlocks(code);
  const same = blocks.filter((block) => block.tag === tag);
  if (same.length > 1) {
    throw new Error(`The code has more than one feature ${tag}`);
  }
  if (same.length) {
    return code.slice(0, same[0].from) + featureCode + code.slice(same[0].to);
  }

  const added = title ? `# ${title}\n${featureCode}` : featureCode;
  const position = getFeaturePosition(code, tag);
  const before = code.slice(0, position).trimEnd();
  const after = code.slice(position).trim();
  return [before, added, after].filter(Boolean).join("\n\n") + "\n";
}

// Where a new feature goes: before the first one that has to come later
export function getFeaturePosition(code, tag) {
  const rank = getFeatureRank(tag);
  const next = findFeatureBlocks(code).find(
    (block) => !block.isGenerated && getFeatureRank(block.tag) > rank
  );
  return next ? getLeadingCommentStart(code, next.from) : getGeneratedStart(code);
}

// Where groups and lookups go that all features can use: above the first feature
export function getTopPosition(code) {
  const [first] = findFeatureBlocks(code);
  return first && !first.isGenerated
    ? getLeadingCommentStart(code, first.from)
    : getGeneratedStart(code);
}

// Add the language systems that are not there yet. They have to be at the top. Without
// any, a font has only "DFLT dflt", so that one has to be written down too.
export function addLanguageSystems(code, systems) {
  const known = getLanguageSystems(code);
  const lines = systems
    .filter((system) => !known.includes(system))
    .map((system) => `languagesystem ${system};`);
  if (!lines.length) {
    return code;
  }
  const codeLines = code.split("\n");
  const last = codeLines.findLastIndex((line) => LANGUAGE_SYSTEM.test(line));
  codeLines.splice(last + 1, 0, ...lines, ...(last < 0 && code.trim() ? [""] : []));
  return codeLines.join("\n");
}

// The comment right above a feature belongs to it
function getLeadingCommentStart(code, position) {
  let start = code.lastIndexOf("\n", position - 1) + 1;
  while (start > 0) {
    const previous = code.lastIndexOf("\n", start - 2) + 1;
    if (!code.slice(previous, start).trim().startsWith("#")) {
      break;
    }
    start = previous;
  }
  return start;
}

// Take a feature out, with the comment `title` if that is right above it
export function removeFeature(code, tag, title = null) {
  for (const { from, to } of findFeatureBlocks(code)
    .filter((block) => block.tag === tag)
    .reverse()) {
    let start = from;
    const lineStart = code.lastIndexOf("\n", from - 1) + 1;
    const previousStart = code.lastIndexOf("\n", lineStart - 2) + 1;
    if (title && lineStart && code.slice(previousStart, from).trim() === `# ${title}`) {
      start = previousStart;
    }
    const parts = [code.slice(0, start).trimEnd(), code.slice(to).trim()];
    code = parts.filter(Boolean).join("\n\n");
    code += code ? "\n" : "";
  }
  return code;
}

// The language systems that the code declares, as "latn dflt"
export const getLanguageSystems = (code) =>
  maskCode(code)
    .split("\n")
    .map((line) => line.match(LANGUAGE_SYSTEM)?.slice(1).join(" "))
    .filter(Boolean);

// The statement around a position, as { text, from, to, context }, where `context`
// is the tag of the feature that it is in.
export function getStatementAt(code, position) {
  const masked = maskCode(code);
  const lineFrom = code.lastIndexOf("\n", position - 1) + 1;
  const lineEnd = code.indexOf("\n", position);
  const lineTo = lineEnd < 0 ? code.length : lineEnd;
  const context =
    findFeatureBlocks(code).find(({ from, to }) => position >= from && position <= to)
      ?.tag ?? null;
  const maskedLine = masked.slice(lineFrom, lineTo);
  if (!maskedLine.trim()) {
    return {
      text: code.slice(lineFrom, lineTo).trim(),
      from: lineFrom,
      to: lineTo,
      context,
    };
  }

  // At either end of a line, take what is on the line
  const indent = maskedLine.length - maskedLine.trimStart().length;
  const lastChar = lineFrom + maskedLine.trimEnd().length - 1;
  let inside = Math.max(lineFrom + indent, Math.min(position, lastChar));
  if (/[;{]/.test(masked[inside]) && inside > lineFrom + indent) {
    inside--;
  }
  let from = inside;
  while (from > 0 && !/[;{}]/.test(masked[from - 1])) {
    from--;
  }
  if (masked[from - 1] === "}") {
    from--; // "} liga;"
  }
  let to = inside;
  while (to < code.length && !/[;{]/.test(masked[to])) {
    to++;
  }
  to = Math.min(to + 1, code.length);
  while (/\s/.test(masked[from])) {
    from++;
  }
  const text = masked.slice(from, to).replace(/\s+/g, " ").trim();
  return { text, original: code.slice(from, to), from, to, context };
}

const MAX_NAMES = 4;

function listNames(text) {
  const names = splitNames(text.replace(/[[\]']/g, " "));
  return names.length > MAX_NAMES
    ? `${names.slice(0, MAX_NAMES - 1).join(", ")} … ${names.at(-1)}`
    : names.join(", ");
}

const isGroup = (text) => /[@[]/.test(text);

// What a statement does, as { key, args } for translate()
export function explainStatement({ text, original = text, context }) {
  const explain = (key, ...args) => ({ key: `feature-code.explain.${key}`, args });
  if (!text) {
    return explain(context ? "empty-inside" : "empty", context);
  }
  if (text.startsWith("#")) {
    return explain("comment");
  }
  let match;
  const t = text.replace(/\s*[;{]$/, "");
  if ((match = /^feature (\w+)/.exec(t))) {
    return explain("feature", match[1]);
  }
  if ((match = /^\} ?(\w*)/.exec(t))) {
    return explain("end", match[1] || context || "");
  }
  if ((match = /^lookup (\S+)/.exec(t))) {
    return explain(text.endsWith("{") ? "lookup" : "lookup-use", match[1]);
  }
  if ((match = /^languagesystem (\S+) (\S+)/.exec(t))) {
    return explain("languagesystem", match[1], match[2]);
  }
  if ((match = /^script (\S+)/.exec(t))) {
    return explain("script", match[1]);
  }
  if ((match = /^language (\S+)/.exec(t))) {
    return explain("language", match[1]);
  }
  if ((match = /^(@\S+) ?= ?(.+)/.exec(t))) {
    return explain("class", match[1], listNames(match[2]));
  }
  if (/^ignore /.test(t)) {
    return explain("ignore");
  }
  if (/^lookupflag /.test(t)) {
    return explain("lookupflag");
  }
  if (/^featureNames$|^cvParameters$/.test(t)) {
    return explain("names");
  }
  if (/^name /.test(t)) {
    return explain("name", /"([^"]*)"/.exec(original)?.[1] ?? "");
  }
  if (/^markClass /.test(t)) {
    return explain("mark-class");
  }
  if ((match = /^(?:pos|position|enum pos) (.+)/.exec(t))) {
    const rule = match[1];
    if (/^(base|mark|ligature) /.test(rule)) {
      return explain("pos-mark");
    }
    if (/^cursive /.test(rule)) {
      return explain("pos-cursive");
    }
    if (rule.includes("'")) {
      return explain("pos-context");
    }
    const value = /^(.+?) ?(-?\d+|<[^>]+>)$/.exec(rule);
    const items = value?.[1].match(/\[[^\]]*\]|\S+/g) ?? [];
    if (items.length === 2 && !value[2].startsWith("<")) {
      const key = value[2].startsWith("-") ? "pos-closer" : "pos-apart";
      return explain(key, ...items.map(listNames), value[2].replace("-", ""));
    }
    return explain("pos", listNames(items.join(" ")));
  }
  if ((match = /^(?:sub|substitute|rsub|reversesub) (.+)$/.exec(t))) {
    const rule = match[1];
    if (rule.includes("'")) {
      const context = /^(.*) by (\S.*)$/.exec(rule);
      const marked = (rule.match(/(\[[^\]]*\]|[^\s\[\]']+) ?'/g) ?? []).join(" ");
      return context
        ? explain("sub-context", listNames(marked), listNames(context[2]))
        : explain("sub-context-lookup", listNames(marked));
    }
    if ((match = /^(.+) from (.+)$/.exec(rule))) {
      return explain("sub-choice", listNames(match[1]), listNames(match[2]));
    }
    if ((match = /^(.+) by (.+)$/.exec(rule))) {
      const [, from, to] = match;
      const count = (from.match(/\[[^\]]*\]|\S+/g) ?? []).length;
      if (count > 1) {
        return explain("sub-ligature", listNames(from), listNames(to));
      }
      if (isGroup(from) && isGroup(to)) {
        return explain("sub-group", listNames(from), listNames(to));
      }
      if (isGroup(from)) {
        return explain("sub-group-one", listNames(from), listNames(to));
      }
      if (to === "NULL") {
        return explain("sub-nothing", listNames(from));
      }
      return splitNames(to).length > 1
        ? explain("sub-many", listNames(from), listNames(to))
        : explain("sub-one", listNames(from), listNames(to));
    }
    return explain("sub-unfinished");
  }
  return explain("unknown");
}

// What to do about a message of the compiler, as { key, args } for translate(), or null
export function getMessageHint(message, code) {
  const [from, to] = message.span ?? [0, 0];
  const found = code.slice(from, to).trim();
  const text = message.text ?? "";
  const hint = (key, ...args) => ({ key: `feature-code.hint.${key}`, args });
  if (/known glyph or a range/i.test(text)) {
    return hint("range");
  }
  if (/glyph not in font/i.test(text)) {
    return hint("no-glyph", found);
  }
  if (/expected ';'/i.test(text)) {
    return hint("semicolon");
  }
  if (/expected tag|mismatch/i.test(text)) {
    return hint("tag");
  }
  if (/undefined|not defined/i.test(text)) {
    return hint("undefined", found);
  }
  if (/length|same number|count/i.test(text)) {
    return hint("length");
  }
  return null;
}
