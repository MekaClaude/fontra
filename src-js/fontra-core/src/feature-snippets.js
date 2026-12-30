// Small pieces of OpenType feature code, to put in a font and fill in.
//
//   id      the texts are feature-code.snippet.<id> and feature-code.snippet.<id>.what
//   code    ${…} is a place to fill in. Places with the same text change together.
//           ${1:…} is the same, for numbers, and gives the order.
//   tag     the feature that the rule belongs to
//   anyTag  the same, but if the cursor is in a feature already, it goes there
//   top     goes above all features
//   whole   the code is a complete feature
//   systems language systems that it needs
//   lesson  the lesson of the OpenType Features course about it

export const FEATURE_SNIPPETS = [
  {
    id: "ligature",
    code: "sub ${f i} by ${f_i};",
    anyTag: "liga",
    lesson: "letters.liga",
  },
  {
    id: "swap",
    code: "sub ${a} by ${a.ss01};",
    anyTag: "ss01",
    lesson: "basics.rule",
  },
  {
    id: "swap-group",
    code: "sub [${a b c}] by [${a.sc b.sc c.sc}];",
    anyTag: "smcp",
    lesson: "basics.classes",
  },
  {
    id: "choice",
    code: "sub ${a} from [${a.alt a.swsh}];",
    anyTag: "salt",
    lesson: "letters.salt",
  },
  {
    id: "before",
    code: "sub ${f}' [${b h k}] by ${f.short};",
    anyTag: "calt",
    lesson: "context.calt",
  },
  {
    id: "after",
    code: "sub [${o v w}] ${r}' by ${r.alt};",
    anyTag: "calt",
    lesson: "context.calt",
  },
  {
    id: "except",
    code: "ignore sub ${n}' [${a e i o u}];\nsub ${n}' by ${n.end};",
    anyTag: "calt",
    lesson: "context.ignore",
  },
  {
    id: "named-set",
    code: `feature \${ss01} {
  featureNames {
    name "\${Round a}";
  };
  sub \${a} by \${a.ss01};
} \${ss01};`,
    tag: "ss01",
    whole: true,
    lesson: "letters.sets",
  },
  {
    id: "group",
    code: "@${ROUND} = [${b d o p q}];",
    top: true,
    lesson: "basics.classes",
  },
  {
    id: "lookup",
    code: "lookup ${SWASHES} {\n  sub ${A} by ${A.swsh};\n} ${SWASHES};",
    top: true,
    lesson: "basics.lookups",
  },
  {
    id: "language",
    code: "script latn;\nlanguage ${ROM};\nsub ${scedilla} by ${scommaaccent};",
    tag: "locl",
    systems: ["DFLT dflt", "latn dflt", "latn ROM"],
    lesson: "languages.locl",
  },
  {
    id: "split",
    code: "sub ${eacute} by ${e acutecomb};",
    tag: "ccmp",
    lesson: "languages.ccmp",
  },
  {
    id: "capital-spacing",
    code: "pos [${1:A B C D E}] <${2:5} 0 ${3:10} 0>;",
    tag: "cpsp",
    lesson: "position.cpsp",
  },
  {
    id: "feature",
    code: "feature ${liga} {\n  ${# your rules}\n} ${liga};",
    tag: "liga",
    whole: true,
    lesson: "basics.what",
  },
];

export const getPlainSnippet = ({ code }) =>
  code.replace(/\$\{(?:\d+:)?([^}]*)\}/g, "$1");

const KEYWORDS = new Set(
  "sub by from ignore feature featureNames name lookup script language languagesystem pos latn".split(
    " "
  )
);

// The glyphs that a snippet uses as an example, and that the font doesn't have
export function getMissingSnippetGlyphs(snippet, glyphMap) {
  if (snippet.id === "feature") {
    return [];
  }
  const names = getPlainSnippet(snippet)
    .replace(/"[^"]*"|@\w+|\blookup \w+|\} \w+|\blanguage \w+|\bfeature \w+/g, " ")
    .match(/[A-Za-z_][\w.]*/g);
  return [...new Set(names)].filter(
    (name) => !KEYWORDS.has(name) && !(name in glyphMap)
  );
}
