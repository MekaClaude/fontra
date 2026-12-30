// lessons.js — the course. Original text, written for this plug-in.
//
// A lesson has ideas, an example to play with, steps for the learner's own
// font, and either an exercise (code that is really compiled and tested) or a
// quiz. tests/lessons.test.mjs runs every example and every solution.
//
// Settings such as { smcp: 1 } switch a feature on; 0 switches it off.
// Actions: "text:…" shows a text in the editor, "try:tag:…" does so with a
// feature on, "fontinfo:…" opens a Font Info page, "myfont" and "reference"
// open that page of the course.

import { translateDocument } from "../texts.js";

const FEATURE_CODE = "fontinfo:opentype-feature-code-panel";

export const UNITS = translateDocument([
  {
    id: "basics",
    title: "How features work",
    lessons: [
      {
        id: "basics.what",
        title: "What a feature is",
        minutes: 5,
        goal: "Understand what happens between typing a letter and seeing it.",
        ideas: [
          "People type characters. Fonts contain glyphs, which are drawings. A font first finds one glyph for each character. Then its features may change that row of glyphs before anybody sees it.",
          "A feature is a named set of rules inside the font. Its name is a tag of four letters, such as liga for ligatures or smcp for small capitals. Applications know these tags and offer them in their menus.",
          "Rules do one of two things. Substitution swaps glyphs: f and i become one joined drawing. Positioning moves glyphs: V slides closer to A. The typed text stays the same either way, so searching and copying still work.",
          "Some features are on from the start, such as liga, calt and kern. Others wait until the reader or designer asks, such as small capitals. You choose the tag, and the tag decides which kind you get.",
        ],
        example: {
          note: "Switch liga off and on. The text does not change, only the glyphs do.",
          text: "fig office flag",
          code: `feature liga {
  sub f i by f_i;
  sub f l by f_l;
  sub f f i by f_f_i;
} liga;`,
          on: { liga: 1 },
        },
        howto: [
          {
            text: "Open the Text panel in the left sidebar and look under Text shaping options. The features of your font are listed there, and a click switches each one.",
          },
          {
            text: "See which features your own font already has.",
            action: "myfont",
          },
        ],
        quiz: {
          question:
            "A reader copies the word “fig”, set with an fi ligature. What is copied?",
          options: [
            {
              text: "The letters f, i and g",
              correct: true,
              why: "Right. Features change the drawings, never the typed text.",
            },
            {
              text: "The ligature glyph and a g",
              why: "The ligature is only a drawing. The text underneath still holds three letters.",
            },
            {
              text: "Nothing, because ligatures cannot be copied",
              why: "The text is still there under the drawings, so it copies as usual.",
            },
          ],
        },
        mistakes: [
          "Giving a small capital the character code of the capital letter. Alternates have no character of their own. A feature is the way to reach them.",
        ],
      },
      {
        id: "basics.names",
        title: "Name glyphs so rules can find them",
        minutes: 6,
        goal: "Use glyph names that you, your code and the app all understand.",
        ideas: [
          "Rules speak about glyphs by name. A clear name makes the rule easy to write, and lets the app write it for you.",
          "An alternate keeps the name of the plain glyph and adds a dot and a suffix: a.ss01 is an alternate a, a.sc is a small capital, one.osf is an old-style one.",
          "A ligature joins the names of its parts with underscores: f_i, f_f_i. The app reads that as f, then i.",
          "Names use plain letters, figures, dots, hyphens and underscores. They cannot start with a figure, so the glyph for 1 is called one.",
        ],
        example: {
          note: "The rule finds a.ss01 by its name. Change the name in the code and see the message you get.",
          text: "a banana",
          code: `feature ss01 {
  sub a by a.ss01;
} ss01;`,
          on: { ss01: 1 },
        },
        howto: [
          {
            text: "Type a slash and a glyph name in the Text panel to call up any glyph, even one without a character.",
            action: "text:/a.ss01",
          },
          {
            text: "If the glyph does not exist yet, double-click its empty place in the editor. The app offers to create it.",
          },
          {
            text: "Draw the alternate, then open the feature code and press “Generate from glyph names”. The app writes the simple rules from your suffixes and shows them before anything changes.",
            action: FEATURE_CODE,
          },
        ],
        exercise: {
          task: "This rule should swap y for its alternate, but the name is wrong. The practice font calls the glyph y.ss01.",
          start: `feature ss01 {
  sub y by y_alternate;
} ss01;`,
          solution: `feature ss01 {
  sub y by y.ss01;
} ss01;`,
          hint: "Everything after “by” has to be the exact name of a glyph in the font.",
          tests: [
            { text: "yo", on: { ss01: 1 }, expect: ["y.ss01", "o"] },
            { text: "yo", on: {}, expect: ["y", "o"] },
          ],
        },
        mistakes: [
          "Writing a.SS01 or A.ss01 for a.ss01. Capitals and lowercase are different names.",
          "Renaming a glyph and forgetting the code that uses it.",
        ],
      },
      {
        id: "basics.rule",
        title: "Write your first rule",
        minutes: 8,
        goal: "Read and write a complete feature with one rule in it.",
        ideas: [
          "A feature opens with the word feature, its tag and a curly bracket. It closes with a curly bracket, the same tag again and a semicolon.",
          "Inside are the rules. “sub a by a.ss01;” reads almost like English: substitute a by a.ss01. The semicolon ends the sentence, and leaving it out is the most common mistake of all.",
          "Text after a # is a note for people. The compiler skips it. Use notes to say why a rule exists.",
          "A feature can hold many rules. A glyph that no rule mentions passes through unchanged.",
        ],
        example: {
          note: "Add a second rule under the first one: sub y by y.ss01;",
          text: "a tidy bay",
          code: `# The friendlier a, for headlines.
feature ss01 {
  sub a by a.ss01;
} ss01;`,
          on: { ss01: 1 },
        },
        howto: [
          {
            text: "Open the feature code of your font. It is one text for the whole font.",
            action: FEATURE_CODE,
          },
          {
            text: "Type a rule for a glyph that exists. Mistakes are listed under the code as you type.",
          },
          {
            text: "Go back to the editor and switch the feature on in the Text panel to see it in your text.",
          },
        ],
        exercise: {
          task: "Write a feature ss02 that swaps l for l.ss02 and I for I.ss02, so that the two can no longer be confused.",
          start: `feature ss02 {
  # your two rules go here
} ss02;`,
          solution: `feature ss02 {
  sub l by l.ss02;
  sub I by I.ss02;
} ss02;`,
          hint: "Two lines, each starting with sub and ending with a semicolon.",
          tests: [
            { text: "Il", on: { ss02: 1 }, expect: ["I.ss02", "l.ss02"] },
            { text: "Il", on: {}, expect: ["I", "l"] },
          ],
        },
        mistakes: [
          "Closing with a different tag from the one you opened with.",
          "Forgetting the semicolon. The message often points at the next word, so look one step back.",
        ],
      },
      {
        id: "basics.classes",
        title: "Classes: many glyphs, one rule",
        minutes: 8,
        goal: "Replace twenty-six rules with one.",
        ideas: [
          "Square brackets make a class, which is a list of glyphs. “sub [a y] by [a.ss01 y.ss01];” holds two rules in one line. The first glyph becomes the first, the second becomes the second.",
          "Both lists must be equally long and in the same order. The order is the only thing that ties them together.",
          "A class can have a name that starts with @. Name it once at the top of the code and use it everywhere.",
          "A hyphen makes a range when only one letter or number changes: [a-z], [A-Z], [a.sc-z.sc]. Figures have names, not numbers, so [zero-nine] does not work. List them.",
        ],
        example: {
          note: "One rule covers the whole alphabet. Type any lowercase word.",
          text: "one rule",
          code: `@LOWERCASE = [a-z];
@SMALLCAPS = [a.sc-z.sc];

feature smcp {
  sub @LOWERCASE by @SMALLCAPS;
} smcp;`,
          on: { smcp: 1 },
        },
        howto: [
          {
            text: "Put your classes at the top of the feature code, before the features that use them.",
            action: FEATURE_CODE,
          },
          {
            text: "Only use glyphs that exist. A range such as [a-z] fails when a single letter is missing, so list the letters while your font is still growing.",
          },
        ],
        exercise: {
          task: "Swap zero, one, two and three for their old-style forms, with one rule and two named classes. The old-style names end in .osf.",
          start: `@LINING = [zero one two three];

feature onum {
  # one rule
} onum;`,
          solution: `@LINING = [zero one two three];
@OLDSTYLE = [zero.osf one.osf two.osf three.osf];

feature onum {
  sub @LINING by @OLDSTYLE;
} onum;`,
          hint: "Add @OLDSTYLE under @LINING, with the four .osf glyphs in the same order.",
          tests: [
            {
              text: "2013",
              on: { onum: 1 },
              expect: ["two.osf", "zero.osf", "one.osf", "three.osf"],
            },
          ],
        },
        mistakes: [
          "Two classes in a different order. The code compiles, and b turns into c.",
          "Using a class before the line that defines it.",
        ],
      },
      {
        id: "basics.lookups",
        title: "Lookups: steps in a row",
        minutes: 9,
        goal: "Know when a second rule can act on the result of the first.",
        ideas: [
          "Rules are grouped into lookups. A lookup is one walk through the text, from start to end. At each place the first rule that fits is used, and the walk moves on.",
          "So inside one lookup a glyph is only changed once. To change the result of a change, you need a second walk, which means a second lookup.",
          "Write “lookup NAME { … } NAME;” to make one yourself. If you do not, the compiler groups neighbouring rules of the same kind for you.",
          "Lookups run in the order in which they are written in the code. The order in which a reader switches the features on makes no difference.",
        ],
        example: {
          note: "First the figure becomes old-style, then a second lookup puts the plain zero back. Delete the second lookup to see the difference.",
          text: "2013",
          code: `feature onum {
  lookup OLDSTYLE {
    sub [zero one two three] by [zero.osf one.osf two.osf three.osf];
  } OLDSTYLE;

  lookup PLAIN_ZERO {
    sub zero.osf by zero;
  } PLAIN_ZERO;
} onum;`,
          on: { onum: 1 },
        },
        howto: [
          {
            text: "Give a lookup a name that says what it does, not a number.",
          },
          {
            text: "In the Characters and Glyphs panel, open the Shaping debugger. It shows your text after every single lookup, which is the quickest way to find a rule that misbehaves.",
          },
        ],
        exercise: {
          task: "The code makes small capitals, then should make the small capital a an ordinary a.ss01 as a joke. Both rules sit in one lookup, so the second never fires. Give each its own lookup.",
          start: `feature smcp {
  lookup BOTH {
    sub a by a.sc;
    sub b by b.sc;
    sub a.sc by a.ss01;
  } BOTH;
} smcp;`,
          solution: `feature smcp {
  lookup SMALLCAPS {
    sub a by a.sc;
    sub b by b.sc;
  } SMALLCAPS;

  lookup JOKE {
    sub a.sc by a.ss01;
  } JOKE;
} smcp;`,
          hint: "Close the first lookup before the last rule, and open a new one with another name.",
          tests: [{ text: "ab", on: { smcp: 1 }, expect: ["a.ss01", "b.sc"] }],
        },
        mistakes: [
          "Expecting the reader's order of clicks to matter. Only the order in the code counts.",
        ],
      },
      {
        id: "basics.errors",
        title: "Read the error messages",
        minutes: 6,
        goal: "Repair broken code without guessing.",
        ideas: [
          "When code has an error, none of it works. The editor keeps showing the last version that compiled, so an old result on screen can mean new code is broken.",
          "Start with the first message. One missing semicolon can cause five more messages below it, and they vanish together.",
          "“Glyph not in font” means a name is misspelled, or the glyph has not been made yet. “Expected ';'” means the sentence before that place is not finished. “Expected tag” means the closing tag differs from the opening one.",
          "Code can also be free of errors and still be wrong. The message list checks the grammar. Your eyes check the meaning.",
        ],
        example: {
          note: "Break this on purpose: remove a semicolon, misspell a glyph, change the last tag. Read what each mistake says.",
          text: "fig",
          code: `feature liga {
  sub f i by f_i;
} liga;`,
          on: { liga: 1 },
        },
        howto: [
          {
            text: "In Font Info, click a message under the code to jump to the place it is about.",
            action: FEATURE_CODE,
          },
          {
            text: "If you are lost, put a # in front of lines until the code works again. The last line you silenced is the one to look at.",
          },
        ],
        exercise: {
          task: "There are three mistakes in this code. Find them all.",
          start: `feature liga {
  sub f i by f_i
  sub f l by fl;
} ligs;`,
          solution: `feature liga {
  sub f i by f_i;
  sub f l by f_l;
} liga;`,
          hint: "One semicolon, one glyph name, one tag.",
          tests: [
            { text: "fi", on: { liga: 1 }, expect: ["f_i"] },
            { text: "fl", on: { liga: 1 }, expect: ["f_l"] },
          ],
        },
        mistakes: ["Fixing the last message first."],
      },
    ],
  },
  {
    id: "letters",
    title: "Letters that change",
    lessons: [
      {
        id: "letters.liga",
        title: "Standard ligatures",
        minutes: 8,
        goal: "Repair the letter pairs that collide.",
        ideas: [
          "In many typefaces the hook of the f runs into the dot of the i. A ligature is one drawing made for the pair. It repairs a collision, so it is on from the start, under the tag liga.",
          "First ask whether you need it. If your f is narrow and nothing touches, a ligature adds work and no beauty.",
          "The rule lists the parts, then the result: sub f i by f_i; Longer combinations win over shorter ones, because the compiler tries the longest first.",
          "A ligature should have the same rhythm and the same weight as the letters around it. If readers notice it in body text, it is too special for liga.",
        ],
        example: {
          note: "Look at “office”. Three letters become one glyph, although the rule for f f also fits.",
          text: "office fig flag off",
          code: `feature liga {
  sub f f by f_f;
  sub f i by f_i;
  sub f l by f_l;
  sub f f i by f_f_i;
} liga;`,
          on: { liga: 1 },
        },
        howto: [
          {
            text: "Set the pairs that can collide in your own font, and look for the f that touches its neighbour.",
            action: "text:fi fl ff fj fb fh fk ffi ffl",
          },
          {
            text: "Create a glyph for each real collision: f_i, f_l and so on. Start from the outlines of the two letters.",
            action: "text:/f_i /f_l /f_f",
          },
          {
            text: "Add the code from the example, then check the word again with the feature on and off.",
            action: "try:liga:fig flag office",
          },
        ],
        exercise: {
          task: "Write the liga feature for f_i, f_f and f_f_i. The word “effi” must come out as e and one ligature.",
          start: `feature liga {
} liga;`,
          solution: `feature liga {
  sub f f i by f_f_i;
  sub f f by f_f;
  sub f i by f_i;
} liga;`,
          hint: "Three rules. The parts before “by” are separate glyphs with spaces between them.",
          tests: [
            { text: "effi", on: {}, expect: ["e", "f_f_i"] },
            { text: "off", on: {}, expect: ["o", "f_f"] },
            { text: "fig", on: {}, expect: ["f_i", "g"] },
          ],
        },
        mistakes: [
          "Drawing an fi ligature because other fonts have one, although nothing collides in yours.",
          "Putting decorative ligatures in liga. They belong in dlig.",
        ],
      },
      {
        id: "letters.dlig",
        title: "Discretionary ligatures",
        minutes: 6,
        goal: "Offer decoration without forcing it on anyone.",
        ideas: [
          "The arch between c and t, or an arrow made from a hyphen and a greater-than sign, repairs nothing. It is an ornament. Its tag is dlig, and it stays off until somebody wants it.",
          "The rules look exactly like those of liga. Only the tag is different, and with it the promise you make to the reader.",
          "One ornament in a headline is charming. The same ornament ten times in a paragraph is noise. That is why the choice belongs to the person who sets the text.",
        ],
        example: {
          note: "Switch dlig off to see how ordinary the text is without it.",
          text: "exact act",
          code: `feature dlig {
  sub c t by c_t;
} dlig;`,
          on: { dlig: 1 },
        },
        howto: [
          {
            text: "Create c_t from your c and your t, and connect them above the x-height.",
            action: "text:/c_t",
          },
          {
            text: "Test it in a word with other ascenders, where the arch can bump into them.",
            action: "try:dlig:exact action architect",
          },
        ],
        exercise: {
          task: "Turn a hyphen followed by a greater-than sign into the arrow glyph hyphen_greater. It has to be off from the start.",
          start: `feature liga {
  sub hyphen greater by hyphen_greater;
} liga;`,
          solution: `feature dlig {
  sub hyphen greater by hyphen_greater;
} dlig;`,
          hint: "The rule is fine. Think about which tag makes it optional, and change it in both places.",
          tests: [
            { text: "a->b", on: {}, expect: ["a", "hyphen", "greater", "b"] },
            { text: "a->b", on: { dlig: 1 }, expect: ["a", "hyphen_greater", "b"] },
          ],
        },
        mistakes: ["Switching an ornament on for everybody by using liga or calt."],
      },
      {
        id: "letters.smcp",
        title: "Small capitals",
        minutes: 10,
        goal: "Build real small capitals and the two features that reach them.",
        ideas: [
          "Small capitals are drawn as their own letters. They are a little taller than the x-height, a little wider than shrunken capitals, and as dark as the lowercase. Capitals that are only scaled down look thin and pale.",
          "smcp turns lowercase into small capitals. c2sc turns capitals into small capitals. A reader who wants a whole word small uses both.",
          "Both features lead to the same drawings: a becomes a.sc and A becomes a.sc too. You draw the set once.",
          "Figures and punctuation next to small capitals look too large. Add small versions later, when the letters are right.",
        ],
        example: {
          note: "Try smcp alone, c2sc alone, then both.",
          text: "The BBC News",
          code: `feature c2sc {
  sub [A-Z] by [a.sc-z.sc];
} c2sc;

feature smcp {
  sub [a-z] by [a.sc-z.sc];
} smcp;`,
          on: { smcp: 1, c2sc: 0 },
        },
        howto: [
          {
            text: "Begin with three: h.sc, o.sc and n.sc. Set them between lowercase letters and compare how dark they are.",
            action: "text:/n/h.sc/o.sc/n.sc/n",
          },
          {
            text: "When the weight is right, draw the rest of the alphabet.",
          },
          {
            text: "“Generate from glyph names” writes smcp from names such as a.sc. It does not write c2sc from them, so add that rule yourself.",
            action: FEATURE_CODE,
          },
        ],
        exercise: {
          task: "smcp is ready. Add c2sc for the letters A, B and C, using the same small capitals.",
          start: `feature smcp {
  sub [a b c] by [a.sc b.sc c.sc];
} smcp;`,
          solution: `feature smcp {
  sub [a b c] by [a.sc b.sc c.sc];
} smcp;

feature c2sc {
  sub [A B C] by [a.sc b.sc c.sc];
} c2sc;`,
          hint: "A second feature with the tag c2sc. Only the class before “by” is different.",
          tests: [
            { text: "Cab", on: { smcp: 1 }, expect: ["C", "a.sc", "b.sc"] },
            { text: "Cab", on: { c2sc: 1 }, expect: ["c.sc", "a", "b"] },
            { text: "Cab", on: { smcp: 1, c2sc: 1 }, expect: ["c.sc", "a.sc", "b.sc"] },
          ],
        },
        mistakes: [
          "Scaling the capitals and stopping there.",
          "Forgetting accented letters. A word that is half small capitals looks broken.",
        ],
      },
      {
        id: "letters.case",
        title: "Punctuation for capitals",
        minutes: 6,
        goal: "Lift hyphens and brackets to the height of capitals.",
        ideas: [
          "Hyphens, brackets and colons are placed to suit lowercase letters. Next to capitals they hang too low.",
          "The feature case swaps them for raised versions. Many design programs switch it on when somebody chooses All Caps from the menu.",
          "The raised glyph is usually the same drawing, moved up. That makes this the cheapest feature with a visible effect, and a good one to do first.",
        ],
        example: {
          note: "Watch the hyphen and the brackets.",
          text: "(ON-OFF)",
          code: `feature case {
  sub [hyphen parenleft parenright] by [hyphen.case parenleft.case parenright.case];
} case;`,
          on: { case: 1 },
        },
        howto: [
          {
            text: "Set punctuation between capitals and look at the heights.",
            action: "text:H-H (H) H:H",
          },
          {
            text: "Create hyphen.case with the hyphen as a component, and move the component up until it sits in the middle of the H. Do the same for the brackets.",
            action: "text:/H/hyphen.case/H",
          },
        ],
        exercise: {
          task: "Add the colon to this feature. Its raised form is colon.case.",
          start: `feature case {
  sub hyphen by hyphen.case;
} case;`,
          solution: `feature case {
  sub hyphen by hyphen.case;
  sub colon by colon.case;
} case;`,
          hint: "One more rule, or one more glyph in a class on each side.",
          tests: [
            {
              text: "A-B:C",
              on: { case: 1 },
              expect: ["A", "hyphen.case", "B", "colon.case", "C"],
            },
          ],
        },
        mistakes: ["Raising the comma and the full stop. They stay on the baseline."],
      },
      {
        id: "letters.sets",
        title: "Stylistic sets",
        minutes: 8,
        goal: "Package a group of alternates, and give the group a name.",
        ideas: [
          "A stylistic set is a group of alternates that belong together. There are twenty, ss01 to ss20, and you decide what each one means.",
          "Give one set one idea: “simpler a and y”, or “letters that cannot be confused”. A set with six unrelated changes is hard to use.",
          "A tag such as ss01 tells the reader nothing. With featureNames you can write a name into the font, and programs that support it show that name in the menu.",
          "For choices about a single letter there are the character variants, cv01 to cv99. One letter, one tag.",
        ],
        example: {
          note: "The name inside the feature is what a menu can show instead of “Set 1”.",
          text: "a daily play",
          code: `feature ss01 {
  featureNames {
    name "Informal a and y";
  };
  sub [a y] by [a.ss01 y.ss01];
} ss01;`,
          on: { ss01: 1 },
        },
        howto: [
          {
            text: "Pick the letter in your font that you argued with yourself about. Its second version is your first alternate.",
            action: "text:/a.ss01",
          },
          {
            text: "Add the code, with a name in plain words. If you press “Generate from glyph names” later, keep a named set out of the generated part, or it will be there twice.",
            action: FEATURE_CODE,
          },
          { text: "Check the set in words.", action: "try:ss01:a daily banana play" },
        ],
        exercise: {
          task: "Make ss02 with the name “Clear I and l”. It swaps I and l for I.ss02 and l.ss02.",
          start: `feature ss02 {
  featureNames {
  };
} ss02;`,
          solution: `feature ss02 {
  featureNames {
    name "Clear I and l";
  };
  sub [I l] by [I.ss02 l.ss02];
} ss02;`,
          hint: "The name line goes inside featureNames. The rule goes after it, still inside the feature.",
          contains: { pattern: 'name\\s+"[^"]+"', message: "The set has no name yet." },
          tests: [{ text: "Il", on: { ss02: 1 }, expect: ["I.ss02", "l.ss02"] }],
        },
        mistakes: [
          "Changing what ss01 means in an update. Documents that use it will change with it.",
        ],
      },
      {
        id: "letters.salt",
        title: "Swashes and a choice of alternates",
        minutes: 7,
        goal: "Offer several versions of one letter behind a single tag.",
        ideas: [
          "So far every rule had one answer. “sub A from [A.alt A.swsh];” gives a list, and the reader picks. Number 1 is the first in the list, number 2 the second.",
          "The tag salt, stylistic alternates, is the usual home for such a list. Swash letters with long strokes go in swsh.",
          "Not every program can show a choice. Many only offer the first one, so put the best alternate first. If an alternate matters, give it a stylistic set as well.",
        ],
        example: {
          note: "Press salt again and again. It steps through the list and then switches off.",
          text: "A Rose",
          code: `feature salt {
  sub A from [A.alt A.swsh];
} salt;`,
          on: { salt: 1 },
        },
        howto: [
          {
            text: "Collect the capitals that open words in your font. These are the best places for a swash.",
            action: "text:Anna Maria Rosa",
          },
          {
            text: "Create the swash with the suffix .swsh, and check that its long stroke does not cross the letter before it.",
            action: "text:/n/space/A.swsh/n/n/a",
          },
        ],
        exercise: {
          task: "Put the swash first and the round A second.",
          start: `feature salt {
  sub A from [A.alt A.swsh];
} salt;`,
          solution: `feature salt {
  sub A from [A.swsh A.alt];
} salt;`,
          hint: "The order in the square brackets is the order of the choices.",
          tests: [
            { text: "A", on: { salt: 1 }, expect: ["A.swsh"] },
            { text: "A", on: { salt: 2 }, expect: ["A.alt"] },
          ],
        },
        mistakes: ["Hiding the best alternate at the end of a long list."],
      },
    ],
  },
  {
    id: "figures",
    title: "Figures",
    lessons: [
      {
        id: "figures.styles",
        title: "Old-style, lining and tabular",
        minutes: 9,
        goal: "Give each kind of text the figures it needs.",
        ideas: [
          "Figures differ in two ways. Height: lining figures are as tall as capitals, and old-style figures rise and fall like lowercase. Width: proportional figures are as wide as they need to be, and tabular figures all have one width.",
          "The tags are lnum, onum, pnum and tnum. The kind that your font shows by itself needs no glyphs with a suffix. You only draw the others.",
          "Tabular figures exist for columns. Every one must have exactly the same width, including the narrow 1, which often gets a foot to fill its space.",
          "If a font has both choices, a reader may want old-style and tabular at once. That is a fourth set of glyphs. Decide early whether you will draw it.",
        ],
        example: {
          note: "Switch tnum on and compare the space around the 1. Then try onum.",
          text: "1110 2475",
          code: `@DEFAULT  = [zero one two three four five six seven eight nine];
@OLDSTYLE = [zero.osf one.osf two.osf three.osf four.osf
             five.osf six.osf seven.osf eight.osf nine.osf];
@TABULAR  = [zero.tf one.tf two.tf three.tf four.tf
             five.tf six.tf seven.tf eight.tf nine.tf];

feature onum {
  sub @DEFAULT by @OLDSTYLE;
} onum;

feature tnum {
  sub @DEFAULT by @TABULAR;
} tnum;`,
          on: { tnum: 1, onum: 0 },
        },
        howto: [
          {
            text: "Look at the figures you have. Are they as tall as the capitals, and do they share one width?",
            action: "text:H0123456789H 1111 0000",
          },
          {
            text: "Draw the missing kind, with the suffix .osf, .lf, .tf or .prop. The app knows these four.",
            action: "text:/one.tf /two.tf /three.tf",
          },
          {
            text: "Set two rows of tabular figures and check that they line up.",
            action: "try:tnum:1111\\n8080",
          },
        ],
        exercise: {
          task: "Write tnum for one, two and three. Afterwards all three must be 560 units wide.",
          start: `feature tnum {
} tnum;`,
          solution: `feature tnum {
  sub [one two three] by [one.tf two.tf three.tf];
} tnum;`,
          hint: "The tabular glyphs end in .tf and are already 560 wide.",
          tests: [
            {
              text: "123",
              on: { tnum: 1 },
              expect: ["one.tf", "two.tf", "three.tf"],
              advances: { 0: 560, 1: 560, 2: 560 },
            },
          ],
        },
        mistakes: [
          "One tabular figure that is a few units wider. The columns drift, and nobody can see why.",
          "Kerning tabular figures. That destroys the column.",
        ],
      },
      {
        id: "figures.frac",
        title: "Fractions",
        minutes: 12,
        goal: "Turn 13/24 into a real fraction, whatever the numbers are.",
        ideas: [
          "You cannot draw every fraction. Draw ten small raised figures, ten small low figures and a slanted bar, and let three lookups build any fraction from them.",
          "Step one swaps the slash for the fraction bar. Step two makes every figure a numerator. Step three walks through the text again: a figure that follows the bar, or follows another denominator, becomes a denominator.",
          "The small mark ' in the third step means “change this one”. The glyphs without it are only looked at. You will use this mark in every rule that depends on its surroundings.",
          "Small figures need a heavier stroke than scaled ones, or the fraction looks pale beside the text.",
        ],
        example: {
          note: "Type any fraction, such as 355/113.",
          text: "1/2 13/24",
          code: `@FIGURES      = [zero one two three four five six seven eight nine];
@NUMERATORS   = [zero.numr one.numr two.numr three.numr four.numr
                 five.numr six.numr seven.numr eight.numr nine.numr];
@DENOMINATORS = [zero.dnom one.dnom two.dnom three.dnom four.dnom
                 five.dnom six.dnom seven.dnom eight.dnom nine.dnom];

feature frac {
  lookup BAR {
    sub slash by fraction;
  } BAR;
  lookup UP {
    sub @FIGURES by @NUMERATORS;
  } UP;
  lookup DOWN {
    sub [fraction @DENOMINATORS] @NUMERATORS' by @DENOMINATORS;
  } DOWN;
} frac;`,
          on: { frac: 1 },
        },
        howto: [
          {
            text: "Draw the numerators first, with the suffix .numr. The denominators are usually the same drawings, moved down to the baseline, so use components.",
            action: "text:/one.numr/fraction/two.dnom",
          },
          {
            text: "The bar has negative space on both sides, so that it tucks under one figure and over the other.",
          },
          {
            text: "The generator writes a plain frac only from glyphs named .frac. For this version, add the code from the example.",
            action: FEATURE_CODE,
          },
        ],
        exercise: {
          task: "The last lookup only changes the first figure after the bar, so 1/24 goes wrong. Repair it.",
          start: `@FIGURES = [one two four];
@UP      = [one.numr two.numr four.numr];
@DOWN    = [one.dnom two.dnom four.dnom];

feature frac {
  lookup BAR { sub slash by fraction; } BAR;
  lookup NUM { sub @FIGURES by @UP; } NUM;
  lookup DEN { sub fraction @UP' by @DOWN; } DEN;
} frac;`,
          solution: `@FIGURES = [one two four];
@UP      = [one.numr two.numr four.numr];
@DOWN    = [one.dnom two.dnom four.dnom];

feature frac {
  lookup BAR { sub slash by fraction; } BAR;
  lookup NUM { sub @FIGURES by @UP; } NUM;
  lookup DEN { sub [fraction @DOWN] @UP' by @DOWN; } DEN;
} frac;`,
          hint: "A figure is a denominator after the bar, and also after another denominator. Put both in one class.",
          tests: [
            {
              text: "1/24",
              on: { frac: 1 },
              expect: ["one.numr", "fraction", "two.dnom", "four.dnom"],
            },
            {
              text: "14/2",
              on: { frac: 1 },
              expect: ["one.numr", "four.numr", "fraction", "two.dnom"],
            },
          ],
        },
        mistakes: [
          "Leaving frac on for a whole paragraph. It turns every figure into a numerator, so people should select only the fraction.",
        ],
      },
      {
        id: "figures.sups",
        title: "Superiors, inferiors and ordinals",
        minutes: 7,
        goal: "Set footnotes, formulas and 1ª properly.",
        ideas: [
          "sups gives raised small figures for footnotes and powers. subs gives lowered ones for formulas such as H₂O.",
          "They are cousins of the fraction figures. Often the drawings are the same and only the height differs, so one set of outlines can serve all four.",
          "ordn is for ordinals, like 1ª and 2º in Spanish, Portuguese and Italian. It should only act on a letter that follows a figure, which makes it a rule with surroundings.",
        ],
        example: {
          note: "The a after the figure changes. The a in “casa” does not.",
          text: "1a casa 2o",
          code: `@FIGURES = [zero one two three four five six seven eight nine];

feature ordn {
  sub @FIGURES [a o]' by [ordfeminine ordmasculine];
} ordn;`,
          on: { ordn: 1 },
        },
        howto: [
          {
            text: "Make the superior figures with the suffix .sups, and .subs for the inferiors, using components of one small set.",
            action: "text:x/two.sups H/two.subs/O",
          },
          {
            text: "Check a footnote number right after a word and right after a full stop.",
            action: "try:sups:word1 end.2",
          },
        ],
        exercise: {
          task: "Write subs for zero, one and two. Their inferior forms end in .subs.",
          start: "",
          solution: `feature subs {
  sub [zero one two] by [zero.subs one.subs two.subs];
} subs;`,
          hint: "Start from the empty page: feature subs { … } subs; with one rule inside.",
          tests: [
            { text: "H2O", on: { subs: 1 }, expect: ["H", "two.subs", "O"] },
            { text: "H2O", on: {}, expect: ["H", "two", "O"] },
          ],
        },
        mistakes: ["Superiors so small that they disappear at reading size."],
      },
      {
        id: "figures.zero",
        title: "Slashed zero",
        minutes: 5,
        goal: "Keep the zero apart from the O.",
        ideas: [
          "In codes and passwords, 0 and O must not be confused. The feature zero swaps the plain zero for one with a slash or a dot.",
          "If the font has several kinds of zero, each needs its own slashed form: zero.tf, zero.osf and so on. Otherwise the slash vanishes when the reader also switches tabular figures on.",
        ],
        example: {
          note: "Switch zero off, and try to tell the two shapes apart.",
          text: "O0 B0O7",
          code: `feature zero {
  sub zero by zero.zero;
} zero;`,
          on: { zero: 1 },
        },
        howto: [
          {
            text: "Compare your O and zero side by side before anything else. The zero should be narrower.",
            action: "text:O0O0 o0o0",
          },
          {
            text: "Create zero.zero. Keep the slash inside the counter, and thinner than the outline.",
            action: "text:/zero.zero",
          },
        ],
        exercise: {
          task: "This code is meant to give a slashed zero, also when old-style figures are on. The order is wrong: onum runs first and takes the zero away. Move zero before onum.",
          start: `feature onum {
  sub [zero one] by [zero.osf one.osf];
} onum;

feature zero {
  sub zero by zero.zero;
} zero;`,
          solution: `feature zero {
  sub zero by zero.zero;
} zero;

feature onum {
  sub [zero one] by [zero.osf one.osf];
} onum;`,
          hint: "Cut the whole zero feature and paste it above onum.",
          tests: [
            { text: "10", on: { zero: 1, onum: 1 }, expect: ["one.osf", "zero.zero"] },
            { text: "10", on: { onum: 1 }, expect: ["one.osf", "zero.osf"] },
          ],
        },
        mistakes: ["A slash so heavy that the zero turns into an 8 at small sizes."],
      },
    ],
  },
  {
    id: "context",
    title: "Rules that look around",
    lessons: [
      {
        id: "context.calt",
        title: "Contextual alternates",
        minutes: 10,
        goal: "Change a glyph only when its neighbours call for it.",
        ideas: [
          "A colon between two figures, as in 10:30, sits too low. Between words it is fine. The rule has to see what stands on either side.",
          "Write the whole situation, and put a ' after the glyph that should change: sub @FIGURES colon' @FIGURES by colon.case; Everything without the mark is only context.",
          "The usual tag is calt, contextual alternates. It is on from the start, so its rules must improve every text and surprise nobody.",
          "Scripts that imitate handwriting use the same idea to rotate between several versions of a letter, and to connect letters well.",
        ],
        example: {
          note: "Only the colon between the figures moves up.",
          text: "at: 10:30",
          code: `@FIGURES = [zero one two three four five six seven eight nine];

feature calt {
  sub @FIGURES colon' @FIGURES by colon.case;
} calt;`,
          on: { calt: 1 },
        },
        howto: [
          {
            text: "Look for a pair in your own font that only goes wrong in certain company.",
            action: "text:10:30 A-B 3-4 (A) (a)",
          },
          {
            text: "First write the situation as a sentence, such as “a hyphen between two capitals goes up”. Then translate it into a rule.",
          },
          {
            text: "Test the situations where nothing should happen, too.",
          },
        ],
        exercise: {
          task: "A hyphen between two capitals becomes hyphen.case. In “a-b” and “A-b” it stays as it is.",
          start: `@CAPITALS = [A-Z];

feature calt {
  sub hyphen by hyphen.case;
} calt;`,
          solution: `@CAPITALS = [A-Z];

feature calt {
  sub @CAPITALS hyphen' @CAPITALS by hyphen.case;
} calt;`,
          hint: "Put @CAPITALS on both sides of the hyphen, and mark the hyphen with '.",
          tests: [
            { text: "A-B", on: {}, expect: ["A", "hyphen.case", "B"] },
            { text: "a-b", on: {}, expect: ["a", "hyphen", "b"] },
            { text: "A-b", on: {}, expect: ["A", "hyphen", "b"] },
          ],
        },
        mistakes: [
          "Forgetting the ' mark. The rule then means something else, or does not compile.",
          "Putting a matter of taste in calt. It is on for everybody.",
        ],
      },
      {
        id: "context.ignore",
        title: "Exceptions, and the ends of words",
        minutes: 10,
        goal: "Say where a rule should not act.",
        ideas: [
          "Some letters get a long final stroke at the end of a word. There is no rule for “end of word”. You say the opposite: not when another letter follows.",
          "“ignore sub n' @LETTERS;” means: if a letter follows this n, leave it alone. The rule after it handles every other n.",
          "Exceptions come first. In a lookup the first match wins, so an exception that stands below the rule is never reached.",
          "Class @LETTERS has to be complete. An é that is missing from it counts as the end of a word.",
        ],
        example: {
          note: "The n and e at the ends of words change. Add a letter to one of them.",
          text: "one green line",
          code: `@LETTERS = [a-z A-Z];

feature calt {
  ignore sub [n e]' @LETTERS;
  sub [n e]' by [n.end e.end];
} calt;`,
          on: { calt: 1 },
        },
        howto: [
          {
            text: "Try a long final stroke on the last letter of a few words.",
            action: "text:one green line, open",
          },
          {
            text: "If the effect is decorative, do not use calt. Put it in swsh or in a stylistic set, where it waits until somebody asks. The tag fina is meant for joined scripts such as Arabic.",
          },
          {
            text: "Check a comma, a full stop and an apostrophe after the letter.",
          },
        ],
        exercise: {
          task: "A at the start of a word becomes A.swsh. An A that follows any letter stays plain. Put the rule in the swsh feature.",
          start: `@LETTERS = [a-z A-Z];

feature swsh {
  sub A' by A.swsh;
} swsh;`,
          solution: `@LETTERS = [a-z A-Z];

feature swsh {
  ignore sub @LETTERS A';
  sub A' by A.swsh;
} swsh;`,
          hint: "Add one ignore line above the rule. This time the letter stands before the A.",
          tests: [
            { text: "Ada", on: { swsh: 1 }, expect: ["A.swsh", "d", "a"] },
            { text: "BAR", on: { swsh: 1 }, expect: ["B", "A", "R"] },
            { text: "a A", on: { swsh: 1 }, expect: ["a", "space", "A.swsh"] },
          ],
        },
        mistakes: ["Writing the exception below the rule."],
      },
    ],
  },
  {
    id: "languages",
    title: "Languages and accents",
    lessons: [
      {
        id: "languages.locl",
        title: "Forms for one language",
        minutes: 9,
        goal: "Show each reader the shape their language expects.",
        ideas: [
          "Some languages share a character but not its shape. Romanian wants a comma under the s, and older Romanian texts use the character that carries a cedilla. The feature locl can draw the comma for Romanian readers and keep the cedilla for Turkish ones.",
          "Rules can be tied to a language. First announce it at the very top with languagesystem, then write script and language inside the feature, above the rules.",
          "Language tags have three letters, such as ROM, TRK, NLD and PLK. They are not the two-letter codes used on the web.",
          "locl is on from the start, but it only acts when the text is marked as that language. In a web page that is the lang attribute.",
        ],
        example: {
          note: "The text is marked as Romanian here. Change the language to None and the cedilla comes back.",
          text: "oraş",
          code: `languagesystem DFLT dflt;
languagesystem latn dflt;
languagesystem latn ROM;

feature locl {
  script latn;
  language ROM;
  sub scedilla by scommaaccent;
} locl;`,
          on: { locl: 1 },
          language: "ROM",
        },
        howto: [
          {
            text: "List the languages you want to support, and look up which of them need their own shapes. Romanian, Turkish, Dutch, Catalan and Polish are common cases.",
          },
          {
            text: "In the Text panel, choose the language under Text shaping options to see its forms in the editor.",
          },
          {
            text: "Keep every languagesystem line at the very top of the code. This course puts them there for you when it adds code to your font.",
            action: FEATURE_CODE,
          },
        ],
        exercise: {
          task: "In Turkish the dot of the i carries meaning, so “fi” must not become a ligature that swallows it. In Turkish text, swap i for i.loclTRK. The ligature rule then no longer fits.",
          start: `languagesystem DFLT dflt;
languagesystem latn dflt;
languagesystem latn TRK;

feature locl {
  script latn;
  language TRK;
} locl;

feature liga {
  sub f i by f_i;
} liga;`,
          solution: `languagesystem DFLT dflt;
languagesystem latn dflt;
languagesystem latn TRK;

feature locl {
  script latn;
  language TRK;
  sub i by i.loclTRK;
} locl;

feature liga {
  sub f i by f_i;
} liga;`,
          hint: "One ordinary rule, under the line “language TRK;”.",
          tests: [
            { text: "fi", language: "TRK", on: {}, expect: ["f", "i.loclTRK"] },
            { text: "fi", on: {}, expect: ["f_i"] },
          ],
        },
        mistakes: [
          "Writing language TR or RO instead of TRK and ROM.",
          "Testing without setting the language, and deciding that the feature is broken.",
        ],
      },
      {
        id: "languages.ccmp",
        title: "Prepare glyphs for accents",
        minutes: 8,
        goal: "Take the dot off the i before an accent lands on it.",
        ideas: [
          "ccmp, glyph composition, runs early and is always on. It gets the glyphs ready for everything that follows.",
          "Its most common job in Latin: an i or a j that is followed by an accent loses its dot.",
          "It can also take a glyph apart. “sub eacute by e acutecomb;” turns one glyph into two, so that the accent can be handled by itself.",
          "Put ccmp near the top of your code, because other features build on its result.",
        ],
        example: {
          note: "The text has an i with a loose acute after it. The accent itself is placed in the next lesson.",
          text: "i\u0301 i j\u0301",
          code: `@TOP_ACCENTS = [acutecomb gravecomb];

feature ccmp {
  sub [i j]' @TOP_ACCENTS by [dotlessi dotlessj];
} ccmp;`,
          on: { ccmp: 1 },
        },
        howto: [
          {
            text: "Make sure your font has dotlessi and dotlessj. Build the i and j from them, with the dot as a separate component.",
            action: "text:/dotlessi /dotlessj /acutecomb",
          },
          {
            text: "Create the accents as combining marks: acutecomb, gravecomb, dieresiscomb and so on.",
          },
        ],
        exercise: {
          task: "Take eacute apart into an e and a separate acutecomb.",
          start: `feature ccmp {
} ccmp;`,
          solution: `feature ccmp {
  sub eacute by e acutecomb;
} ccmp;`,
          hint: "This is a ligature rule the other way round: one glyph before “by”, two after it.",
          tests: [{ text: "é", on: {}, expect: ["e", "acutecomb"] }],
        },
        mistakes: ["An accent that collides with the dot of the i."],
      },
      {
        id: "languages.mark",
        title: "Place accents with anchors",
        minutes: 9,
        goal: "Let one accent fit every letter.",
        ideas: [
          "An accent must sit in a different place on every letter. Instead of drawing each combination, you give each letter an anchor, which is a point that says “accents attach here”, and give the accent a matching point.",
          "The font then lays one point on the other. The feature is called mark, and it is always on. Its companion mkmk stacks one accent on another.",
          "In this app you rarely write that code. Name the anchor top on the letter and _top on the accent, with the underscore, and the app makes the feature from the anchors.",
          "Reading the code once still helps you to understand what the anchors do. In the example, the numbers are the coordinates of the points.",
        ],
        example: {
          note: "Change the numbers behind “base e” and watch the accent travel.",
          text: "e\u0301 a\u0301 o\u0300",
          code: `markClass [acutecomb gravecomb] <anchor 0 560> @TOP;

feature mark {
  pos base e <anchor 280 560> mark @TOP;
  pos base [a o] <anchor 270 560> mark @TOP;
} mark;`,
          on: { mark: 1 },
        },
        howto: [
          {
            text: "Open the letter e, add an anchor named top above it, at the height where accents begin.",
            action: "text:e",
          },
          {
            text: "Open acutecomb and add an anchor named _top at the foot of the accent.",
            action: "text:/acutecomb",
          },
          {
            text: "Set the letter with the accent. It moves into place at once, without any code.",
            action: "text:/e/acutecomb /a/acutecomb",
          },
        ],
        exercise: {
          task: "Give the capital E an anchor, so that the accent stands above it. The point is 290 across and 760 up.",
          start: `markClass acutecomb <anchor 0 560> @TOP;

feature mark {
  pos base e <anchor 280 560> mark @TOP;
} mark;`,
          solution: `markClass acutecomb <anchor 0 560> @TOP;

feature mark {
  pos base e <anchor 280 560> mark @TOP;
  pos base E <anchor 290 760> mark @TOP;
} mark;`,
          hint: "Copy the line for e, and change the letter and the two numbers.",
          tests: [
            // E is 540 wide, and the accent starts from its right edge.
            {
              text: "E\u0301",
              on: {},
              expect: ["E", "acutecomb"],
              offsets: { 1: [-250, 200] },
            },
          ],
        },
        mistakes: [
          "Naming the anchor of the accent top, without the underscore.",
          "Accents at slightly different heights on every letter. Use one height for the whole lowercase.",
        ],
      },
    ],
  },
  {
    id: "position",
    title: "Moving glyphs",
    lessons: [
      {
        id: "position.kern",
        title: "Kerning, seen from inside",
        minutes: 8,
        goal: "Understand what the Kerning Tool writes for you.",
        school: "spacing.kerning",
        ideas: [
          "Kerning is a feature like the others. A rule names two glyphs and an amount: “pos A V -80;” makes the A 80 units narrower when a V follows.",
          "Letters with the same side share their kerning. With classes, one rule covers A, Á, À and Â against V, W and Y.",
          "Use the Kerning Tool for this, not code. It shows what you are doing, and it handles groups and several weights. The app writes the feature when the font is exported.",
          "An exception for a single pair comes before the rule for its group. The tool also does that for you.",
        ],
        example: {
          note: "Change -80 to -200, then to 0.",
          text: "AVATAR LV",
          code: `@V_LIKE = [V W Y];

feature kern {
  pos A V -80;
  pos V A -80;
  pos T A -70;
  pos A T -70;
  pos L @V_LIKE -90;
} kern;`,
          on: { kern: 1 },
        },
        howto: [
          {
            text: "Finish the spacing first. Kerning only repairs what spacing cannot solve.",
          },
          {
            text: "Set the classic problem pairs and choose the Kerning Tool in the toolbar.",
            action: "text:AVATAR To LY Wa P. r,",
          },
          {
            text: "Do not also write a kern feature by hand in the same font. Two sources for one thing are hard to keep apart.",
          },
        ],
        exercise: {
          task: "Bring T closer to a, e and o by 60 units, with one rule and a class.",
          start: `feature kern {
} kern;`,
          solution: `feature kern {
  pos T [a e o] -60;
} kern;`,
          hint: "pos, the first glyph, the class in square brackets, the amount, a semicolon.",
          tests: [
            { text: "To", on: {}, expect: ["T", "o"], advances: { 0: 500 } },
            { text: "Te", on: {}, expect: ["T", "e"], advances: { 0: 500 } },
            { text: "TH", on: {}, expect: ["T", "H"], advances: { 0: 560 } },
          ],
        },
        mistakes: ["Kerning before the sidebearings are finished."],
      },
      {
        id: "position.cpsp",
        title: "Space between capitals",
        minutes: 6,
        goal: "Open up words in capitals with a single rule.",
        ideas: [
          "Capitals are spaced to stand in front of lowercase. In a word that is all capitals they look cramped. cpsp adds a little space around each.",
          "A full positioning rule has four numbers in angle brackets: move right, move up, add width, add height. “<10 0 20 0>” moves the glyph 10 to the right and makes it 20 wider, so both sides gain 10.",
          "Like case, it is off from the start, and only a few programs switch it on by themselves. It is a small courtesy to the people who set titles.",
        ],
        example: {
          note: "Exaggerate: try <60 0 120 0>.",
          text: "HAMBURG",
          code: `feature cpsp {
  pos [A-Z] <10 0 20 0>;
} cpsp;`,
          on: { cpsp: 1 },
        },
        howto: [
          {
            text: "Set a word in capitals at the size of a title and decide how much air it needs. One or two hundredths of the em is a good start.",
            action: "text:HAMBURG OXFORD",
          },
          {
            text: "Test it together with case and kern, since titles use all three.",
          },
        ],
        exercise: {
          task: "Add 15 units on each side of A, B and C.",
          start: `feature cpsp {
  pos [A B C] <10 0 20 0>;
} cpsp;`,
          solution: `feature cpsp {
  pos [A B C] <15 0 30 0>;
} cpsp;`,
          hint: "Moving by 15 opens the left side. The width has to grow by both sides together.",
          tests: [
            {
              text: "AB",
              on: { cpsp: 1 },
              expect: ["A", "B"],
              advances: { 0: 630, 1: 620 },
              offsets: { 0: [15, 0], 1: [15, 0] },
            },
          ],
        },
        mistakes: [
          "Widening without moving. All the new space then lands on the right.",
        ],
      },
    ],
  },
  {
    id: "ship",
    title: "Plan, test and release",
    lessons: [
      {
        id: "ship.plan",
        title: "Choose what your font needs",
        minutes: 6,
        goal: "Pick a short list of features you can finish.",
        school: "shipping.production",
        ideas: [
          "Every feature is a promise. It has to work for every letter, in every weight, with every accent, for as long as people use the font.",
          "For a first text font: kerning, accents with anchors, and the ligatures that repair collisions. Then case, tabular figures and fractions, if the text calls for them.",
          "For a display font: a stylistic set or two and some swashes will do more than small capitals.",
          "Three features that always work beat fifteen that work in the regular weight.",
        ],
        example: {
          note: "A sensible starter: one repair, one help for capitals, one choice. Try each of them.",
          text: "Final OFF-SITE day",
          code: `feature liga {
  sub f i by f_i;
  sub f l by f_l;
} liga;

feature case {
  sub hyphen by hyphen.case;
} case;

feature ss01 {
  featureNames { name "Informal a and y"; };
  sub [a y] by [a.ss01 y.ss01];
} ss01;`,
          on: { liga: 1, case: 1, ss01: 0 },
        },
        howto: [
          {
            text: "Write down who will use the font, and for what. Then walk through the reference and mark at most five features.",
            action: "reference",
          },
          {
            text: "See what your glyph names already promise.",
            action: "myfont",
          },
        ],
        quiz: {
          question:
            "You are finishing a small text font for invoices. Which feature comes first?",
          options: [
            {
              text: "Tabular figures",
              correct: true,
              why: "Yes. Invoices are columns of numbers, and the numbers have to line up.",
            },
            {
              text: "Swash capitals",
              why: "Beautiful on a wine label. On an invoice nobody will look for them.",
            },
            {
              text: "Ornamental ligatures",
              why: "They decorate headlines. An invoice needs clear figures.",
            },
          ],
        },
        mistakes: ["Starting small capitals a week before the release."],
      },
      {
        id: "ship.order",
        title: "Put features in the right order",
        minutes: 9,
        goal: "Stop features from getting in each other's way.",
        ideas: [
          "Lookups run from the top of the code to the bottom, whichever features are on. So the order of the features in your code is a design decision.",
          "Here is the classic trap. If liga stands above smcp, “fi” becomes a ligature first. The small capitals then find no f and no i, and one lowercase ligature is left standing among them.",
          "An order that works for most Latin fonts: ccmp, locl, then small capitals and case, then figures and fractions, then contextual alternates, then stylistic sets, and ligatures last.",
          "If a combination still fails, look at the glyph names at each step. A rule can only change the glyph it names.",
        ],
        example: {
          note: "Both features are on, and the word breaks. Move smcp above liga and it heals.",
          text: "final",
          code: `feature liga {
  sub f i by f_i;
} liga;

feature smcp {
  sub [a-z] by [a.sc-z.sc];
} smcp;`,
          on: { liga: 1, smcp: 1 },
        },
        howto: [
          {
            text: "Open your code and read only the feature names, from top to bottom.",
            action: FEATURE_CODE,
          },
          {
            text: "The generated part always comes last, and puts liga before the small capitals. If your font has both, write those two by hand above it, small capitals first.",
          },
          {
            text: "Use the Shaping debugger to see which lookup took a glyph away.",
          },
        ],
        exercise: {
          task: "With ss01 on, the a should become a.ss01. With small capitals on as well, small capitals should win. Change the order.",
          start: `feature ss01 {
  sub a by a.ss01;
} ss01;

feature smcp {
  sub [a b] by [a.sc b.sc];
} smcp;`,
          solution: `feature smcp {
  sub [a b] by [a.sc b.sc];
} smcp;

feature ss01 {
  sub a by a.ss01;
} ss01;`,
          hint: "The feature that should win has to reach the a first.",
          tests: [
            { text: "ab", on: { ss01: 1, smcp: 1 }, expect: ["a.sc", "b.sc"] },
            { text: "ab", on: { ss01: 1 }, expect: ["a.ss01", "b"] },
          ],
        },
        mistakes: ["Testing each feature alone, and never two together."],
      },
      {
        id: "ship.test",
        title: "Test features where people use them",
        minutes: 10,
        goal: "Check the finished font outside the editor.",
        ideas: [
          "The editor shapes text the way browsers do. Still, export the font and try it in at least one browser and one design program, because menus differ and some features cannot be reached everywhere.",
          'On the web there are readable properties for the common features, such as font-variant-caps: small-caps and font-variant-numeric: tabular-nums. For stylistic sets, font-feature-settings: "ss01" 1 works with any tag.',
          'Setting font-feature-settings replaces the whole list. A second rule with only "ss02" switches the first one off again.',
          "Test three things for each feature: it works alone, it works with its likely partners, and it leaves other text alone.",
        ],
        example: {
          note: "Switch all three on together and look for a letter that got left behind.",
          text: "Office 1-2",
          code: `feature smcp {
  sub [a-z] by [a.sc-z.sc];
} smcp;

feature onum {
  sub [one two] by [one.osf two.osf];
} onum;

feature case {
  sub hyphen by hyphen.case;
} case;`,
          on: { smcp: 1, onum: 1, case: 0 },
        },
        howto: [
          {
            text: "Export the font from the File menu, install it under a test name, and set one page with every feature on it.",
          },
          {
            text: "Write a short list for your users: each tag, what it does and one example. A good specimen does this with pictures.",
          },
          {
            text: "Then go on to the release.",
            path: "release",
          },
        ],
        quiz: {
          question:
            'A page sets font-feature-settings: "ss01" 1 for the body, and font-feature-settings: "onum" 1 for a table in it. What does the table show?',
          options: [
            {
              text: "Old-style figures only",
              correct: true,
              why: "Right. The new list replaces the old one. Write both tags to keep both.",
            },
            {
              text: "Both features",
              why: "The lists are not added together. The table's own list replaces the one it inherited.",
            },
            {
              text: "The first stylistic set only",
              why: "The table has its own setting, and that one wins.",
            },
          ],
        },
        mistakes: [
          "Testing an old copy. Programs keep fonts in memory, so change the test name with each export.",
        ],
      },
    ],
  },
]);
