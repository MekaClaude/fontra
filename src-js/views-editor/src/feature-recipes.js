// The features that the Feature Builder can make without anyone writing code.
//
// A recipe knows which glyphs a feature needs, finds them in the font by their names,
// and suggests the ones that are missing. Everything here is plain data in, plain data
// out: `glyphMap` is { glyph name: [code points] }. The DOM side is in
// panel-feature-builder.js, making glyphs is in feature-starters.js.
//
// A rule is { from: [glyph names], to: glyph name }, with `before` and `after` (lists
// of glyph names) for a rule that looks at the neighbors.
//
// `onlyWhenFound` hides a recipe from fonts that have no glyphs for it. It then needs no
// example in the practice font.
//
// To add a recipe: add it to RECIPES, and its texts to the language files, as
// feature-builder.recipe.<id>.name, .what and .tip.

import {
  findFeatureBlocks,
  formatFeature,
  getStatementAt,
  parseSimpleFeature,
} from "@fontra/core/feature-text.js";

const letters = [..."abcdefghijklmnopqrstuvwxyz"];
const figures = "zero one two three four five six seven eight nine".split(" ");

export const RECIPE_GROUPS = ["join", "capitals", "figures", "alternates"];

const pair = (from, to, starter) => ({ from: from.split(" "), to, starter });

// Glyphs with one of `suffixes`, as rules from the glyph that has the plain name
function findSuffixes(glyphMap, ...suffixes) {
  const rules = [];
  const seen = new Set();
  for (const suffix of suffixes) {
    for (const glyphName of Object.keys(glyphMap)) {
      const base = glyphName.slice(0, -suffix.length);
      if (glyphName.endsWith(suffix) && base in glyphMap && !seen.has(base)) {
        seen.add(base);
        rules.push(pair(base, glyphName));
      }
    }
  }
  return rules;
}

// f_i, f_f_i.liga: the names of the parts, with _ between them
function findLigatures(glyphMap, suffixes) {
  const rules = [];
  for (const glyphName of Object.keys(glyphMap)) {
    const [base, ...rest] = glyphName.split(".");
    const parts = base.split("_");
    if (
      parts.length > 1 &&
      suffixes.includes(rest.join(".")) &&
      parts.every((part) => part && part in glyphMap)
    ) {
      rules.push({ from: parts, to: glyphName });
    }
  }
  return rules;
}

function findByCodePoint(glyphMap, table) {
  const names = new Map();
  for (const [glyphName, codePoints] of Object.entries(glyphMap)) {
    for (const codePoint of codePoints ?? []) {
      names.set(codePoint, glyphName);
    }
  }
  return Object.entries(table)
    .map(([codePoint, from]) => ({ from: from.split(" "), to: names.get(+codePoint) }))
    .filter(({ from, to }) => to && from.every((glyphName) => glyphName in glyphMap));
}

const isCapital = (glyphMap, glyphName) =>
  (glyphMap[glyphName] ?? []).some((codePoint) =>
    /^\p{Lu}$/u.test(String.fromCodePoint(codePoint))
  );

const isSmall = (glyphMap, glyphName) => {
  const codePoints = glyphMap[glyphName] ?? [];
  return !codePoints.length || !isCapital(glyphMap, glyphName);
};

const figureIdeas = (suffix, starter) =>
  figures.map((name) => pair(name, name + suffix, { ...starter, base: name }));

// `starter` says how to make a first version of a missing glyph, see feature-starters.js
export const RECIPES = [
  {
    id: "liga",
    group: "join",
    isAutomatic: true,
    lesson: "letters.liga",
    readsLetters: true,
    sample: "office first flag",
    find: (glyphMap) => [
      ...findLigatures(glyphMap, ["", "liga"]),
      // The ligatures that have a character of their own, whatever they are called
      ...findByCodePoint(glyphMap, {
        0xfb00: "f f",
        0xfb01: "f i",
        0xfb02: "f l",
        0xfb03: "f f i",
        0xfb04: "f f l",
      }),
    ],
    ideas: () =>
      ["f i", "f l", "f f", "f f i", "f f l"].map((from) =>
        pair(from, from.replaceAll(" ", "_"), { kind: "join" })
      ),
    example: [pair("f i", "f_i"), pair("f f i", "f_f_i"), pair("f l", "f_l")],
  },
  {
    id: "dlig",
    group: "join",
    lesson: "letters.dlig",
    readsLetters: true,
    sample: "act best",
    find: (glyphMap) => [
      ...findLigatures(glyphMap, ["dlig"]),
      ...findByCodePoint(glyphMap, {
        0x2192: "hyphen greater",
        0x2190: "less hyphen",
      }),
    ],
    ideas: () =>
      ["c t", "s t"].map((from) =>
        pair(from, `${from.replaceAll(" ", "_")}.dlig`, { kind: "join" })
      ),
    example: [pair("c t", "c_t")],
    exampleText: "act fact",
  },
  {
    id: "smcp",
    group: "capitals",
    lesson: "letters.smcp",
    sample: "Small Caps",
    find: (glyphMap) =>
      findSuffixes(glyphMap, ".sc", ".smcp").filter(({ from }) =>
        isSmall(glyphMap, from[0])
      ),
    ideas: () =>
      letters.map((letter) =>
        pair(letter, `${letter}.sc`, { kind: "smallcap", base: letter.toUpperCase() })
      ),
    example: letters.map((letter) => pair(letter, `${letter}.sc`)),
  },
  {
    id: "c2sc",
    group: "capitals",
    lesson: "letters.smcp",
    sample: "NASA",
    find: (glyphMap) => {
      const rules = findSuffixes(glyphMap, ".c2sc", ".sc").filter(({ from }) =>
        isCapital(glyphMap, from[0])
      );
      const seen = new Set(rules.map(({ from }) => from[0]));
      // The small capitals of the lowercase are the same letters
      for (const letter of letters) {
        const capital = letter.toUpperCase();
        const to = [`${letter}.sc`, `${letter}.smcp`].find((name) => name in glyphMap);
        if (to && capital in glyphMap && !seen.has(capital)) {
          rules.push(pair(capital, to));
        }
      }
      return rules;
    },
    ideas: () =>
      letters.map((letter) => {
        const base = letter.toUpperCase();
        return pair(base, `${letter}.sc`, { kind: "smallcap", base });
      }),
    example: letters.map((letter) => pair(letter.toUpperCase(), `${letter}.sc`)),
  },
  {
    id: "case",
    group: "capitals",
    lesson: "letters.case",
    sample: "(A-B)",
    find: (glyphMap) => findSuffixes(glyphMap, ".case"),
    ideas: () =>
      [
        "hyphen",
        "endash",
        "emdash",
        "parenleft",
        "parenright",
        "bracketleft",
        "bracketright",
        "colon",
        "guillemetleft",
        "guillemetright",
        "guillemotleft",
        "guillemotright",
        "at",
      ].map((name) => pair(name, `${name}.case`, { kind: "raise", base: name })),
    example: ["hyphen", "parenleft", "parenright"].map((name) =>
      pair(name, `${name}.case`)
    ),
  },
  {
    id: "onum",
    group: "figures",
    lesson: "figures.styles",
    sample: "0123456789",
    find: (glyphMap) => findSuffixes(glyphMap, ".osf", ".onum"),
    ideas: () => figureIdeas(".osf", { kind: "copy" }),
    example: figures.map((name) => pair(name, `${name}.osf`)),
  },
  {
    id: "lnum",
    group: "figures",
    lesson: "figures.styles",
    sample: "0123456789",
    // Only for a font whose normal figures are old-style ones
    onlyWhenFound: true,
    find: (glyphMap) => findSuffixes(glyphMap, ".lf", ".lnum"),
    ideas: () => [],
    example: null,
  },
  {
    id: "tnum",
    group: "figures",
    lesson: "figures.styles",
    sample: "1171 4080",
    find: (glyphMap) => findSuffixes(glyphMap, ".tf", ".tnum"),
    ideas: () => figureIdeas(".tf", { kind: "tabular" }),
    example: figures.map((name) => pair(name, `${name}.tf`)),
  },
  {
    id: "pnum",
    group: "figures",
    lesson: "figures.styles",
    sample: "1171 4080",
    onlyWhenFound: true,
    find: (glyphMap) => findSuffixes(glyphMap, ".prop", ".pnum"),
    ideas: () => [],
    example: null,
  },
  {
    id: "frac",
    group: "figures",
    lesson: "figures.frac",
    sample: "1/2 3/4",
    kind: "fractions",
    // Glyphs that the code needs, whatever the rules are
    helpers: { fraction: { kind: "bar", base: "slash", codePoint: 0x2044 } },
    // A pair of small figures is one row: both have to be there
    find: (glyphMap) =>
      figures
        .filter((name) => [".numr", ".dnom"].every((s) => name + s in glyphMap))
        .map((name) => ({ from: [name], to: `${name}.numr`, also: `${name}.dnom` })),
    ideas: () =>
      figures.map((name) => ({
        from: [name],
        to: `${name}.numr`,
        also: `${name}.dnom`,
        starter: { kind: "numerator", base: name },
        alsoStarter: { kind: "denominator", base: name },
      })),
    example: figures.map((name) => ({
      from: [name],
      to: `${name}.numr`,
      also: `${name}.dnom`,
    })),
  },
  {
    id: "sups",
    group: "figures",
    lesson: "figures.sups",
    sample: "x2 y3",
    find: (glyphMap) => {
      const rules = findSuffixes(glyphMap, ".sups", ".superior");
      const seen = new Set(rules.map(({ from }) => from[0]));
      return [
        ...rules,
        ...findByCodePoint(glyphMap, {
          0x2070: "zero",
          0xb9: "one",
          0xb2: "two",
          0xb3: "three",
          0x2074: "four",
          0x2075: "five",
          0x2076: "six",
          0x2077: "seven",
          0x2078: "eight",
          0x2079: "nine",
        }).filter(({ from }) => !seen.has(from[0])),
      ];
    },
    ideas: () => figureIdeas(".sups", { kind: "superior" }),
    example: figures.map((name) => pair(name, `${name}.sups`)),
  },
  {
    id: "subs",
    group: "figures",
    lesson: "figures.sups",
    sample: "H2O CO2",
    find: (glyphMap) => findSuffixes(glyphMap, ".subs", ".inferior"),
    ideas: () => figureIdeas(".subs", { kind: "inferior" }),
    example: figures.map((name) => pair(name, `${name}.subs`)),
  },
  {
    id: "zero",
    group: "figures",
    lesson: "figures.zero",
    sample: "O0 100",
    find: (glyphMap) => findSuffixes(glyphMap, ".zero", ".slash"),
    ideas: () => [pair("zero", "zero.zero", { kind: "copy", base: "zero" })],
    example: [pair("zero", "zero.zero")],
  },
  {
    id: "swsh",
    group: "alternates",
    lesson: "letters.salt",
    sample: "ABRQ",
    find: (glyphMap) => findSuffixes(glyphMap, ".swsh"),
    ideas: () =>
      ["A", "Q", "R"].map((name) =>
        pair(name, `${name}.swsh`, { kind: "copy", base: name })
      ),
    example: [pair("A", "A.swsh")],
    exampleText: "An Ace",
  },
  {
    id: "salt",
    group: "alternates",
    lesson: "letters.salt",
    sample: "ag",
    onlyWhenFound: true,
    find: (glyphMap) => findSuffixes(glyphMap, ".salt", ".alt"),
    ideas: () => [],
    example: [pair("A", "A.alt")],
    exampleText: "An Ace",
  },
  {
    id: "calt",
    group: "alternates",
    isAutomatic: true,
    lesson: "context.calt",
    sample: "wolf (of)",
    kind: "context",
    // Which neighbors matter is not in a name, so this can only be suggested
    find: () => [],
    ideas: (glyphMap) =>
      "f" in glyphMap
        ? [
            {
              ...pair("f", "f.short", { kind: "copy", base: "f" }),
              before: [],
              after: [
                "parenright",
                "bracketright",
                "question",
                "quotedbl",
                "b",
                "h",
                "k",
              ].filter((name) => name in glyphMap),
            },
          ].filter(({ after }) => after.length)
        : [],
    example: [
      { ...pair("n", "n.end"), before: [], after: ["space"] },
      { ...pair("e", "e.end"), before: [], after: ["space"] },
    ],
    exampleText: "been one ",
  },
];

const STYLISTIC_SET = {
  group: "alternates",
  lesson: "letters.sets",
  sample: "again",
  hasName: true,
  ideas: (tag) =>
    ["a", "g", "y"].map((name) =>
      pair(name, `${name}.${tag}`, { kind: "copy", base: name })
    ),
};

// All recipes for a font. There is one for each stylistic set that the font has, or has
// glyphs for, and one for the next set.
export function getRecipes(glyphMap, code) {
  const tags = new Set(findFeatureBlocks(code).map(({ tag }) => tag));
  for (const glyphName of Object.keys(glyphMap)) {
    const tag = /\.(ss\d\d)$/.exec(glyphName)?.[1];
    if (tag && tag >= "ss01" && tag <= "ss20") {
      tags.add(tag);
    }
  }
  const sets = [...tags].filter((tag) => /^ss(0[1-9]|1\d|20)$/.test(tag));
  for (let number = 1; number <= 20; number++) {
    const tag = `ss${String(number).padStart(2, "0")}`;
    if (!sets.includes(tag)) {
      sets.push(tag);
      break;
    }
  }
  return [
    ...RECIPES.map((recipe) => ({ ...recipe, tag: recipe.id })),
    ...sets.sort().map((tag) => ({
      ...STYLISTIC_SET,
      id: "set",
      tag,
      number: parseInt(tag.slice(2)),
      find: (glyphMap) => findSuffixes(glyphMap, `.${tag}`),
      ideas: () => STYLISTIC_SET.ideas(tag),
      example: [pair("a", "a.ss01"), pair("y", "y.ss01")],
      exampleText: "always",
    })),
  ];
}

export const getRuleKey = ({ from, before = [], after = [] }) =>
  [before.join(" "), from.join(" "), after.join(" ")].join("|");

const uniqueRules = (rules) => [
  ...new Map(rules.map((rule) => [getRuleKey(rule), rule])).values(),
];

// Everything the panel shows about a recipe:
//   status    "added", "ready" (the glyphs are there), "glyphs" (they can be made),
//             "letters" (the normal letters have to be there first) or "code"
//             (the font has this feature, but with code that only a person can change)
//   added     rules that the font has
//   found     rules that could be added right now
//   ideas     rules whose glyph still has to be made
export function getRecipeState(recipe, glyphMap, code) {
  const blocks = findFeatureBlocks(code).filter(({ tag }) => tag === recipe.tag);
  let added = [];
  let name = null;
  let isReadable = true;
  if (blocks.length) {
    const read = blocks.length === 1 && readRecipeBlock(recipe, code, blocks[0]);
    isReadable = !!read;
    added = read?.rules ?? [];
    name = read?.name ?? null;
  }
  const known = new Set(added.map(getRuleKey));
  const isNew = (rule) => !known.has(getRuleKey(rule)) && known.add(getRuleKey(rule));
  const found = uniqueRules(recipe.find(glyphMap))
    .filter(isNew)
    .sort(compareRules(glyphMap));
  const missing = Object.keys(recipe.helpers ?? {}).filter(
    (glyphName) => !(glyphName in glyphMap)
  );
  const allIdeas = recipe.ideas(glyphMap);
  const ideas = allIdeas
    .filter(
      (rule) =>
        isNew(rule) &&
        rule.from.every((glyphName) => glyphName in glyphMap) &&
        (rule.starter?.base ?? rule.from[0]) in glyphMap
    )
    // One that was made already can be used right away
    .filter((rule) => !(isComplete(rule, glyphMap) && found.push(rule)));
  return {
    status: blocks.length
      ? isReadable
        ? "added"
        : "code"
      : found.length && !missing.length
        ? "ready"
        : allIdeas.length && !ideas.length
          ? "letters"
          : "glyphs",
    added,
    found,
    ideas,
    name,
    missing,
    letters: [...new Set(allIdeas.flatMap(({ from }) => from))].filter(
      (glyphName) => !(glyphName in glyphMap)
    ),
  };
}

export const isComplete = ({ to, also }, glyphMap) =>
  to in glyphMap && (!also || also in glyphMap);

// In the order of the characters
const compareRules = (glyphMap) => {
  const order = ({ from }) => glyphMap[from[0]]?.[0] ?? Infinity;
  return (a, b) =>
    order(a) - order(b) || a.from.length - b.from.length || (a.to < b.to ? -1 : 1);
};

// The code for the chosen rules
export function writeRecipe(recipe, rules, name = null) {
  return recipe.kind === "fractions"
    ? writeFractions(rules)
    : formatFeature(recipe.tag, rules, recipe.hasName ? name : null);
}

function readRecipeBlock(recipe, code, { from, to, bodyFrom, bodyTo }) {
  if (recipe.kind === "fractions") {
    return readFractions(code.slice(from, to));
  }
  const read = parseSimpleFeature(code.slice(bodyFrom, bodyTo));
  if (!read || (read.name && !recipe.hasName)) {
    return null;
  }
  // Rules with neighbors have no place in the list of the other recipes
  const hasContext = read.rules.some(({ before, after }) => before || after);
  return hasContext && recipe.kind !== "context" ? null : read;
}

function writeFractions(rules) {
  const names = (getName) => `[${rules.map(getName).join(" ")}]`;
  const plain = names(({ from }) => from[0]);
  const up = names(({ to }) => to);
  const down = names(({ also }) => also);
  return `feature frac {
  lookup FRACTION_BAR {
    sub slash by fraction;
  } FRACTION_BAR;
  lookup FRACTION_UP {
    sub ${plain} by ${up};
  } FRACTION_UP;
  lookup FRACTION_DOWN {
    sub [fraction ${down.slice(1, -1)}] ${up}' by ${down};
  } FRACTION_DOWN;
} frac;`;
}

// Only if it is exactly what writeFractions() makes
function readFractions(block) {
  const match = /sub \[([^\]]+)\] by \[([^\]]+)\];/.exec(block);
  const down = /' by \[([^\]]+)\];/.exec(block);
  if (!match || !down) {
    return null;
  }
  const [plain, up, low] = [match[1], match[2], down[1]].map((text) => text.split(" "));
  const rules = plain.map((name, index) => ({
    from: [name],
    to: up[index],
    also: low[index],
  }));
  const normalize = (text) => text.replace(/\s+/g, " ").trim();
  return normalize(writeFractions(rules)) === normalize(block) ? { rules } : null;
}

// The statements of a piece of code, in order, for the explanation next to it
export function getStatements(code) {
  const statements = [];
  let position = 0;
  while (position < code.length) {
    if (/\s/.test(code[position])) {
      position++;
      continue;
    }
    const statement = getStatementAt(code, position);
    statements.push(statement);
    position = Math.max(statement.to, position + 1);
  }
  return statements;
}

// What somebody typed in "When I type", as glyph names: "fi", "f i" or "hyphen greater".
// Returns { names } or { unknown }.
export function readTypedGlyphs(text, glyphMap, characterMap, readsLetters = false) {
  const names = [];
  for (const word of text.trim().split(/\s+/).filter(Boolean)) {
    const characters = [...word].map((char) => characterMap[char.codePointAt(0)]);
    const isKnownText = characters.every(Boolean);
    if (word in glyphMap && !(readsLetters && isKnownText && characters.length > 1)) {
      names.push(word);
    } else if (isKnownText) {
      names.push(...characters);
    } else {
      return { unknown: word };
    }
  }
  return { names };
}

// A name for a new alternate: a.ss01, f_i, A.swsh. The rest of the app, and other
// programs, understand these.
export function suggestGlyphName(recipe, from) {
  const suffix = { smcp: "sc", c2sc: "sc", onum: "osf", tnum: "tf", calt: "alt" }[
    recipe.tag
  ];
  const base = from.join("_");
  if (recipe.tag === "liga") {
    return base;
  }
  return `${recipe.tag === "c2sc" ? base.toLowerCase() : base}.${suffix ?? recipe.tag}`;
}

const getCharacter = (glyphMap, glyphName) => {
  const codePoint = glyphMap[glyphName]?.[0];
  return codePoint === undefined ? null : String.fromCodePoint(codePoint);
};

// A few glyphs that show what a feature does, as { before, after }: lists of names
export function getPicture(recipe, rules) {
  const [rule] = rules;
  if (recipe.kind === "fractions") {
    const other = rules[1] ?? rule;
    return {
      before: [rule.from[0], "slash", other.from[0]],
      after: [rule.to, "fraction", other.also],
    };
  }
  if (recipe.kind === "context") {
    const [before, after] = [rule.before.slice(0, 1), rule.after.slice(0, 1)];
    return {
      before: [...before, ...rule.from, ...after],
      after: [...before, rule.to, ...after],
    };
  }
  if (recipe.group === "join") {
    return { before: rule.from, after: [rule.to] };
  }
  const some = rules.slice(0, 3);
  return { before: some.flatMap(({ from }) => from), after: some.map(({ to }) => to) };
}

const LIGATURE_WORDS = {
  fi: "find",
  fl: "flag",
  ff: "off",
  ffi: "office",
  ffl: "waffle",
  ct: "act",
  st: "best",
  tt: "letter",
  Th: "The",
  fj: "fjord",
};

// A short text that shows what the rules do, with only characters that the font has
export function getSampleText(recipe, rules, glyphMap) {
  const available = new Set(
    Object.values(glyphMap)
      .flat()
      .map((codePoint) => String.fromCodePoint(codePoint))
  );
  const canType = (text) =>
    [...text].every((char) => char === " " || available.has(char));
  const typed = rules
    .map(({ from, before = [], after = [] }) => {
      const spell = (names) =>
        names.map((name) => getCharacter(glyphMap, name) ?? "").join("");
      return {
        text: spell(from),
        full: spell(before.slice(0, 1)) + spell(from) + spell(after.slice(0, 1)),
      };
    })
    .filter(({ text }) => text);
  const covers = (text) => typed.some((item) => text.includes(item.full));

  if (!typed.length) {
    return recipe.sample;
  }
  if (recipe.kind === "context") {
    return typed
      .slice(0, 4)
      .map(({ full }) => full)
      .join(" ");
  }
  if (canType(recipe.sample) && covers(recipe.sample) && typed.length > 2) {
    return recipe.sample;
  }
  if (recipe.group === "join") {
    return typed
      .slice(0, 4)
      .map(({ text }) =>
        canType(LIGATURE_WORDS[text] ?? "") ? (LIGATURE_WORDS[text] ?? text) : text
      )
      .join(" ");
  }
  const sample = typed
    .slice(0, 10)
    .map(({ text }) => text)
    .join("");
  return recipe.kind === "fractions" ? `${sample[0]}/${sample.at(-1)}` : sample;
}
