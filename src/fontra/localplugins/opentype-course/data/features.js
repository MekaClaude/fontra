// features.js — the reference: the features a Latin type designer meets.
//
// `on` says whether programs normally apply the feature by themselves.
// `suffix` is the glyph-name ending the app's own generator understands.

import { translateDocument } from "../texts.js";

export const FEATURE_GROUPS = translateDocument([
  "Letters",
  "Figures",
  "Context",
  "Languages and accents",
  "Position",
  "Joined scripts",
]);

const f = (group, tag, name, what, more = {}) => ({ group, tag, name, what, ...more });

export const FEATURES = translateDocument([
  f(
    "Letters",
    "liga",
    "Standard ligatures",
    "Joins letters that would collide, such as f and i.",
    {
      on: true,
      code: "sub f i by f_i;",
      suffix: "f_i",
      css: "font-variant-ligatures: common-ligatures",
      lesson: "letters.liga",
    }
  ),
  f(
    "Letters",
    "dlig",
    "Discretionary ligatures",
    "Decorative ligatures that the reader chooses.",
    {
      code: "sub c t by c_t;",
      suffix: "c_t.dlig",
      css: "font-variant-ligatures: discretionary-ligatures",
      lesson: "letters.dlig",
    }
  ),
  f(
    "Letters",
    "hlig",
    "Historical ligatures",
    "Ligatures of older printing, for period texts.",
    {
      code: "sub longs t by longs_t;",
      css: "font-variant-ligatures: historical-ligatures",
      lesson: "letters.dlig",
    }
  ),
  f("Letters", "smcp", "Small capitals", "Lowercase letters become small capitals.", {
    code: "sub [a-z] by [a.sc-z.sc];",
    suffix: "a.sc",
    css: "font-variant-caps: small-caps",
    lesson: "letters.smcp",
  }),
  f(
    "Letters",
    "c2sc",
    "Capitals to small capitals",
    "Capitals become small capitals.",
    {
      code: "sub [A-Z] by [a.sc-z.sc];",
      suffix: "A.c2sc",
      css: "font-variant-caps: all-small-caps (with smcp)",
      lesson: "letters.smcp",
    }
  ),
  f("Letters", "case", "Case-sensitive forms", "Raises punctuation to suit capitals.", {
    code: "sub hyphen by hyphen.case;",
    suffix: "hyphen.case",
    css: 'font-feature-settings: "case" 1',
    lesson: "letters.case",
  }),
  f("Letters", "ss01", "Stylistic sets, ss01 to ss20", "A named group of alternates.", {
    code: "sub a by a.ss01;",
    suffix: "a.ss01",
    css: 'font-feature-settings: "ss01" 1',
    lesson: "letters.sets",
  }),
  f(
    "Letters",
    "cv01",
    "Character variants, cv01 to cv99",
    "Alternates of one single character.",
    {
      code: "sub a by a.cv01;",
      suffix: "a.cv01",
      css: 'font-feature-settings: "cv01" 1',
      lesson: "letters.sets",
    }
  ),
  f(
    "Letters",
    "salt",
    "Stylistic alternates",
    "One or more alternates to choose from.",
    {
      code: "sub A from [A.alt A.swsh];",
      suffix: "a.salt",
      css: 'font-feature-settings: "salt" 1',
      lesson: "letters.salt",
    }
  ),
  f("Letters", "swsh", "Swashes", "Letters with long decorative strokes.", {
    code: "sub A by A.swsh;",
    css: 'font-feature-settings: "swsh" 1',
    lesson: "letters.salt",
  }),
  f("Letters", "titl", "Titling", "Lighter or finer capitals for very large sizes.", {
    code: "sub A by A.titl;",
    css: "font-variant-caps: titling-caps",
    lesson: "letters.sets",
  }),
  f(
    "Letters",
    "aalt",
    "Access all alternates",
    "Collects every alternate of a glyph, for the glyph palette of a program.",
    {
      code: "feature salt;",
      lesson: "letters.salt",
    }
  ),

  f("Figures", "lnum", "Lining figures", "Figures as tall as the capitals.", {
    code: "sub one.osf by one;",
    suffix: "one.lf",
    css: "font-variant-numeric: lining-nums",
    lesson: "figures.styles",
  }),
  f(
    "Figures",
    "onum",
    "Old-style figures",
    "Figures that rise and fall like lowercase.",
    {
      code: "sub one by one.osf;",
      suffix: "one.osf",
      css: "font-variant-numeric: oldstyle-nums",
      lesson: "figures.styles",
    }
  ),
  f("Figures", "tnum", "Tabular figures", "Figures of one width, for columns.", {
    code: "sub one by one.tf;",
    suffix: "one.tf",
    css: "font-variant-numeric: tabular-nums",
    lesson: "figures.styles",
  }),
  f("Figures", "pnum", "Proportional figures", "Figures with their natural widths.", {
    code: "sub one.tf by one;",
    suffix: "one.prop",
    css: "font-variant-numeric: proportional-nums",
    lesson: "figures.styles",
  }),
  f("Figures", "frac", "Fractions", "Builds a fraction from figures and a slash.", {
    code: "sub [fraction @DENOMINATORS] @NUMERATORS' by @DENOMINATORS;",
    css: "font-variant-numeric: diagonal-fractions",
    lesson: "figures.frac",
  }),
  f(
    "Figures",
    "numr",
    "Numerators",
    "The upper figures of a fraction, by themselves.",
    {
      code: "sub one by one.numr;",
      suffix: "one.numr",
      css: 'font-feature-settings: "numr" 1',
      lesson: "figures.frac",
    }
  ),
  f(
    "Figures",
    "dnom",
    "Denominators",
    "The lower figures of a fraction, by themselves.",
    {
      code: "sub one by one.dnom;",
      suffix: "one.dnom",
      css: 'font-feature-settings: "dnom" 1',
      lesson: "figures.frac",
    }
  ),
  f(
    "Figures",
    "sups",
    "Superscript",
    "Small raised figures, for footnotes and powers.",
    {
      code: "sub one by one.sups;",
      suffix: "one.sups",
      css: "font-variant-position: super",
      lesson: "figures.sups",
    }
  ),
  f("Figures", "subs", "Subscript", "Small lowered figures, for formulas.", {
    code: "sub two by two.subs;",
    suffix: "two.subs",
    css: "font-variant-position: sub",
    lesson: "figures.sups",
  }),
  f("Figures", "ordn", "Ordinals", "Raised letters after a figure, as in 1ª.", {
    code: "sub @FIGURES a' by ordfeminine;",
    suffix: "a.ordn",
    css: "font-variant-numeric: ordinal",
    lesson: "figures.sups",
  }),
  f("Figures", "zero", "Slashed zero", "A zero that cannot be mistaken for an O.", {
    code: "sub zero by zero.zero;",
    suffix: "zero.zero",
    css: "font-variant-numeric: slashed-zero",
    lesson: "figures.zero",
  }),

  f(
    "Context",
    "calt",
    "Contextual alternates",
    "Swaps a glyph because of its neighbours.",
    {
      on: true,
      code: "sub @FIGURES colon' @FIGURES by colon.case;",
      css: "font-variant-ligatures: contextual",
      lesson: "context.calt",
    }
  ),
  f(
    "Context",
    "clig",
    "Contextual ligatures",
    "Ligatures that only form in certain surroundings.",
    {
      on: true,
      code: "sub f' i' by f_i;",
      css: "font-variant-ligatures: common-ligatures",
      lesson: "context.calt",
    }
  ),
  f(
    "Context",
    "rclt",
    "Required contextual alternates",
    "Swaps a design cannot do without. Variable fonts often use it to change a glyph at heavy weights.",
    {
      on: true,
      code: "sub dollar by dollar.bold;",
      lesson: "context.calt",
    }
  ),
  f("Context", "rlig", "Required ligatures", "Ligatures a script cannot do without.", {
    on: true,
    code: "sub lam-ar.init alef-ar.fina by lam_alef-ar;",
    lesson: "letters.liga",
  }),

  f(
    "Languages and accents",
    "locl",
    "Localised forms",
    "The shapes that one language expects.",
    {
      on: true,
      code: "language ROM; sub scedilla by scommaaccent;",
      lesson: "languages.locl",
    }
  ),
  f(
    "Languages and accents",
    "ccmp",
    "Glyph composition",
    "Joins or splits glyphs before anything else happens.",
    {
      on: true,
      code: "sub i' @TOP_ACCENTS by dotlessi;",
      lesson: "languages.ccmp",
    }
  ),
  f(
    "Languages and accents",
    "mark",
    "Mark to base",
    "Places accents on letters. The app makes it from anchors.",
    {
      on: true,
      code: "pos base e <anchor 280 560> mark @TOP;",
      lesson: "languages.mark",
    }
  ),
  f(
    "Languages and accents",
    "mkmk",
    "Mark to mark",
    "Stacks one accent on another. The app makes it from anchors.",
    {
      on: true,
      code: "pos mark acutecomb <anchor 0 760> mark @TOP;",
      lesson: "languages.mark",
    }
  ),

  f(
    "Position",
    "kern",
    "Kerning",
    "Adjusts the space of certain pairs. Use the Kerning Tool.",
    {
      on: true,
      code: "pos A V -80;",
      css: "font-kerning: normal",
      lesson: "position.kern",
    }
  ),
  f("Position", "cpsp", "Capital spacing", "Adds air between capitals.", {
    code: "pos [A-Z] <10 0 20 0>;",
    css: 'font-feature-settings: "cpsp" 1',
    lesson: "position.cpsp",
  }),

  f(
    "Joined scripts",
    "init",
    "Initial forms",
    "The shape at the start of a word, in scripts such as Arabic.",
    {
      on: true,
      code: "sub beh-ar by beh-ar.init;",
      lesson: "context.ignore",
    }
  ),
  f("Joined scripts", "medi", "Medial forms", "The shape in the middle of a word.", {
    on: true,
    code: "sub beh-ar by beh-ar.medi;",
    lesson: "context.ignore",
  }),
  f("Joined scripts", "fina", "Final forms", "The shape at the end of a word.", {
    on: true,
    code: "sub beh-ar by beh-ar.fina;",
    lesson: "context.ignore",
  }),
  f(
    "Joined scripts",
    "curs",
    "Cursive attachment",
    "Connects letters at entry and exit points. The app makes it from anchors.",
    {
      on: true,
      code: "pos cursive beh-ar.medi <anchor 400 0> <anchor 0 0>;",
      lesson: "languages.mark",
    }
  ),
]);

// Places to read further. Links only.
export const FURTHER_READING = translateDocument([
  {
    title: "Registered features",
    by: "Microsoft, OpenType specification",
    url: "https://learn.microsoft.com/en-us/typography/opentype/spec/featurelist",
    why: "The official list of tags and what each one is for.",
  },
  {
    title: "OpenType Feature File Specification",
    by: "Adobe",
    url: "https://adobe-type-tools.github.io/afdko/OpenTypeFeatureFileSpecification.html",
    why: "The complete grammar of the code in this course.",
  },
  {
    title: "The OpenType Cookbook",
    by: "Tal Leming",
    url: "https://opentypecookbook.com",
    why: "A friendly, free introduction with many recipes.",
  },
  {
    title: "Fonts and Layout for Global Scripts",
    by: "Simon Cozens",
    url: "https://simoncozens.github.io/fonts-and-layout/",
    why: "A free book that goes much further, also beyond Latin.",
  },
  {
    title: "OpenType fonts guide",
    by: "MDN",
    url: "https://developer.mozilla.org/en-US/docs/Web/CSS/Guides/Fonts/OpenType_fonts",
    why: "How web pages switch features on.",
  },
]);
