// lessons.js — the course. Original text and exercises, written for this
// plug-in. The technique comes from the video in VIDEO; `at` is the second
// where that step starts.
//
// A lesson has ideas, a drawing to play with, steps for the learner's own
// font, and either an exercise (checked on the outlines) or a quiz.
//
// scene:    { letter, axes } a letter, or "stroke" for the stroke alone;
//           `axes` are the sliders to show. { word: true } shows the word.
// exercise: `start` changes the axis values of some strokes; the learner sets
//           `axes` until the outline matches, or until the `joins` fit.
//           `solution` is one right answer, for the hint button and the tests.
// Actions:  "text:…" shows a text in the editor, "fontinfo:…" opens a Font Info
//           page, "workshop:n" opens a letter in the workshop, "add" puts the
//           practice stroke in the font, "myfont" opens that page.

import { translateDocument } from "../texts.js";

export const VIDEO = Object.freeze({
  title: "Designing with variable components",
  by: "Black[Foundry]",
  url: "https://www.youtube.com/watch?v=R9mSgVaH6ro",
});

export const videoAt = (seconds) => `${VIDEO.url}&t=${seconds}s`;

export const FURTHER_READING = translateDocument([
  {
    title: "Designing with variable components (Fontra documentation)",
    url: "https://docs.fontra.xyz/how-tos/draw/designing-with-variable-components",
    why: "The steps of the video as a short list.",
  },
  {
    title: "Building VARC fonts, by Simon Cozens",
    url: "https://simoncozens.github.io/building-varc-fonts",
    why: "How a finished font file can store such parts. Technical, for later.",
  },
]);

const WEIGHTS = ["weight_left", "weight_right"];
const HEIGHTS = ["height_left", "height_right"];
const STEMS = ["stem_left", "stem_right"];
const WIDTHS = ["width_left", "width_right"];

export const UNITS = translateDocument([
  {
    id: "idea",
    title: "The idea",
    lessons: [
      {
        id: "idea.stroke",
        title: "One stroke, a whole word",
        minutes: 5,
        at: 0,
        goal: "See how a single drawing can become six different letters.",
        ideas: [
          "Copperplate writing repeats a few movements: a thick stroke down, a hairline up, a turn between them. The letters differ in how long, how wide and how heavy each movement is.",
          "So you can draw that movement once, as a glyph with sliders of its own. Then you place it several times in a letter and give each copy different slider settings.",
          "A glyph with its own sliders is called a variable component. The sliders are its glyph axes. They belong to that one glyph and never show up in the finished font's menu.",
          "The gain comes later. Improve the one stroke, and every letter built from it improves too.",
        ],
        scene: { word: true },
        note: "Each colour is one copy of the same stroke. Only the two crossbars are drawn separately.",
        howto: [
          {
            text: "Look at a letter you have drawn already. Count the movements that come back in other letters.",
          },
          {
            text: "Open the workshop and take the letter o apart. It is two copies of the stroke.",
            action: "workshop:o",
          },
        ],
        quiz: {
          question: "You make the stroke a little rounder. What happens to the word?",
          options: [
            {
              text: "Every letter built from it becomes rounder",
              correct: true,
              why: "Right. The letters hold a reference to the stroke and settings for it, not a copy of its outline.",
            },
            {
              text: "Nothing, until you update each letter",
              why: "There is nothing to update. The letters look at the stroke each time they are drawn.",
            },
            {
              text: "Only the letter you are editing changes",
              why: "All letters that use the stroke look at the same drawing, so they change together.",
            },
          ],
        },
        mistakes: [
          "Building a part before you know the style. Sketch a few letters first, and let them show you which movement repeats.",
        ],
      },
      {
        id: "idea.copies",
        title: "Each copy has its own settings",
        minutes: 5,
        at: 250,
        goal: "Know the difference between a normal component and a variable one.",
        ideas: [
          "A normal component is a stamp. You can move, turn and scale it, but scaling also changes the thickness, and that spoils the stroke.",
          "A variable component changes shape instead. You make it narrower or taller with an axis, and the thickness stays as you drew it.",
          "The settings are saved with each copy. Two copies in the same letter can look quite different.",
        ],
        scene: { letter: "o", axes: WEIGHTS },
        note: "Click one half of the o and change its weight. The other half stays as it is.",
        howto: [
          {
            text: "In a letter, right-click the canvas and choose Add Component. Pick the glyph with the axes.",
          },
          {
            text: "Select the component. Its sliders are in the Selection Info panel, under Location.",
          },
        ],
        quiz: {
          question:
            "The n needs a narrower arch with the same thickness. What do you do?",
          options: [
            {
              text: "Scale the component to 80% horizontally",
              why: "That also makes the thick stroke 20% thinner, so it no longer matches the other letters.",
            },
            {
              text: "Use a width axis of the component",
              correct: true,
              why: "Right. The width axis moves the sides together and leaves the thickness alone.",
            },
            {
              text: "Draw a second, narrower stroke",
              why: "It works, but now there are two drawings to keep alike.",
            },
          ],
        },
        mistakes: [
          "Scaling a component to make it fit. Turning and mirroring are safe. Scaling changes the weight.",
        ],
      },
    ],
  },
  {
    id: "stroke",
    title: "Make the stroke",
    lessons: [
      {
        id: "stroke.draw",
        title: "Draw it thin and simple",
        minutes: 10,
        at: 81,
        goal: "Draw the lower half of an oval as a closed, hairline shape.",
        ideas: [
          "Start with the thinnest version. It is the default, and every slider will add something to it.",
          "Half an oval has very few points: both ends and the bottom, outside and inside. Few points make the later steps easy, because you will move the same points again and again.",
          "The shape must be closed. An open line has no inside, so it cannot get heavier.",
        ],
        scene: { letter: "stroke", axes: [], points: true },
        note: "The practice stroke with its points. It is slanted already, which the lesson after next explains.",
        howto: [
          {
            text: "Create a glyph for the part. A name without a character is best, such as compo. Type /compo in the text, then double-click the empty glyph to create it.",
            action: "text:/compo",
          },
          {
            text: "Draw an ellipse with the shape tool. Select the points at its left and right ends, right-click and choose Break Contour. Delete the upper half.",
          },
          {
            text: "Copy the curve and paste it. Move the copy up by 10 units. That is your hairline.",
          },
          {
            text: "Select the two loose points at one end, right-click and close the contour. Do the same at the other end.",
          },
          {
            text: "Short of time? Put the practice stroke in your font and use that one.",
            action: "add",
          },
        ],
        quiz: {
          question: "Why begin with the thin version?",
          options: [
            {
              text: "Thin shapes load faster",
              why: "The number of points matters for that, not how thin the shape is.",
            },
            {
              text: "It is the plain starting point that each axis adds to",
              correct: true,
              why: "Right. With everything at its lowest, each slider has one clear job.",
            },
            {
              text: "Fontra only accepts a thin default",
              why: "Any drawing can be the default. Thin is simply practical here.",
            },
          ],
        },
        mistakes: [
          "Leaving the ends open. The shape then disappears as soon as it is filled.",
          "Adding points you do not need. Each one has to be moved in every source.",
        ],
      },
      {
        id: "stroke.weight",
        title: "Add a slider for each side",
        minutes: 12,
        at: 141,
        goal: "Make a glyph axis and give it a source, so that the slider does something.",
        ideas: [
          "An axis is only a range with a name: weight_left, from 10 to 100. By itself it changes nothing.",
          "A source gives it meaning. At weight_left 100 you draw what the stroke looks like there. Fontra works out everything in between.",
          "One axis for the left end and one for the right gives you a stroke that is heavy on one side and thin on the other. That contrast is what makes copperplate.",
          "Let the numbers mean something. When 70 on the slider is 70 units on the canvas, you can copy a value from one letter to the next without guessing.",
        ],
        scene: { letter: "stroke", axes: WEIGHTS, points: true },
        note: "Move both sliders. Watch which points move, and which stay.",
        howto: [
          {
            text: "Open Designspace Navigation. Next to Glyph axes, open Edit glyph axes. Add weight_left and weight_right: minimum 10, default 10, maximum 100.",
          },
          {
            text: "Under Glyph sources, press + and set weight_left to 100. Leave the other axis at 10.",
          },
          {
            text: "In that new source, move the inner points of the left end until the end is 100 units wide. Then do the same for weight_right.",
          },
          {
            text: "Check whether every axis has a source.",
            action: "myfont",
          },
        ],
        exercise: {
          task: "Make the stroke match the grey shape: heavy on the left, a hairline on the right.",
          letter: "stroke",
          axes: WEIGHTS,
          start: {},
          solution: { 0: { weight_left: 70 } },
          hint: "Only one of the two sliders has to move.",
        },
        mistakes: [
          "Editing the wrong source. Look at the pencil in the list of glyph sources before you move a point.",
          "Changing both ends in one source. Keep one job for each source, and the sliders stay independent.",
        ],
      },
      {
        id: "stroke.slant",
        title: "Slant everything at once",
        minutes: 8,
        at: 285,
        goal: "Slant the stroke in all of its sources with one action.",
        ideas: [
          "Copperplate leans far to the right. The video uses 30 degrees, and so does the practice stroke.",
          "Slant the part itself, not every letter. Then each copy leans the same way.",
          "All sources must be slanted together. If one stays upright, its slider will also straighten the stroke.",
          "A half turn of 180 degrees keeps the slant. That is why the upper half of the o can be the same stroke turned around. A mirror image would lean the wrong way.",
        ],
        scene: { letter: "o", axes: [] },
        note: "Both halves lean the same way, although one is turned upside down.",
        howto: [
          {
            text: "In the list of glyph sources, click the pencil at the top of the column. Your next edit now goes to all compatible sources.",
          },
          {
            text: "Select the whole contour. In the Transformation panel, choose the bottom as origin and skew by 30 degrees.",
          },
          {
            text: "Look at the curve afterwards. Slanting often leaves one side too flat or too tight. Correct it while all sources are still being edited.",
          },
          {
            text: "Switch the extra pencils off again.",
          },
        ],
        quiz: {
          question:
            "You need the upper half of a slanted o. How do you place the copy?",
          options: [
            {
              text: "Flip it vertically only",
              why: "One flip reverses the slant. The upper half would lean to the left.",
            },
            {
              text: "Turn it by 180 degrees",
              correct: true,
              why: "Right. A half turn, or two flips, keeps the slant.",
            },
            {
              text: "Rotate it by 30 degrees",
              why: "That tips the shape over, and it still curves the wrong way.",
            },
          ],
        },
        mistakes: [
          "Forgetting that several sources are still being edited. The next small correction then goes everywhere.",
        ],
      },
      {
        id: "stroke.height",
        title: "Shorten either end",
        minutes: 8,
        at: 350,
        goal: "Add height axes, so that a stroke can stop early.",
        ideas: [
          "A connecting stroke does not climb to the full height. It leaves the letter and stops about halfway, where the next letter takes over.",
          "Here the default is the largest value, not the smallest. Lowering the slider takes something away.",
          "Decide where strokes meet and use that height everywhere. A guideline halfway up the x-height helps you find it again.",
        ],
        scene: { letter: "stroke", axes: HEIGHTS, points: true },
        note: "The curve becomes flatter as the end comes down. Below about 100 it looks squashed, so do not go that low without a reason.",
        howto: [
          {
            text: "Add height_left and height_right. Use the height of your drawing as default and maximum, and a small number as minimum.",
          },
          {
            text: "Make a source at the minimum of each axis, and move the points of that end down, along the slant.",
          },
          {
            text: "Return to your letter. The new sliders are in Selection Info already.",
          },
        ],
        exercise: {
          task: "Turn the stroke into a connection: heavy on the left, with a thin, shorter end on the right.",
          letter: "stroke",
          axes: [...WEIGHTS, ...HEIGHTS],
          start: {},
          solution: { 0: { weight_left: 70, height_right: 150 } },
          hint: "The thick end stays at full height. The thin end comes down to 150.",
        },
        mistakes: [
          "Moving the end straight down. In a slanted stroke it has to move along the slant, or the end shifts sideways.",
        ],
      },
      {
        id: "stroke.stem",
        title: "Hide a stem in the stroke",
        minutes: 12,
        at: 474,
        goal: "Add points that do nothing, until a slider pulls them into a stem.",
        ideas: [
          "The a, n and t need a straight stem. It can live inside the same stroke, folded away.",
          "Add two extra points at each end and put them exactly on top of the corner points. You cannot see them. In the stem source you pull them up, and a straight stem appears.",
          "Every source needs the same points in the same order. So add the points while all sources are being edited. If one source lacks them, the glyph cannot change smoothly any more.",
          "Pull the stem along the slant. At 30 degrees the line runs at 60 degrees from the baseline.",
        ],
        scene: { letter: "stroke", axes: [...STEMS, ...WEIGHTS], points: true },
        note: "At 0 the extra points hide under the corners. Raise stem_left to see them appear.",
        howto: [
          {
            text: "Switch on the pencils of all glyph sources. With the pen tool, add two points on each side of the stroke, near the end.",
          },
          {
            text: "Move the new points onto the corners. In the weight sources the corner sits elsewhere, so do those one at a time.",
          },
          {
            text: "Add the axes stem_left and stem_right, starting at 0. Make a source for each and pull the end points up along the slant. A guideline at 60 degrees keeps the line straight.",
          },
          {
            text: "Check that all sources still match.",
            action: "myfont",
          },
        ],
        exercise: {
          task: "Make the main stroke of a t: a tall, heavy stem on the left and a short hairline on the right.",
          letter: "stroke",
          axes: [...WEIGHTS, "height_right", ...STEMS],
          start: {},
          solution: { 0: { weight_left: 70, height_right: 150, stem_left: 420 } },
          hint: "Set the weight first. Then raise stem_left to 420, and lower height_right to 150.",
          tolerance: 10,
        },
        mistakes: [
          "Adding the points in one source only. Fontra then marks the glyph as incompatible.",
          "Leaving the hidden points a few units off. That gives a small bump in every letter.",
        ],
      },
      {
        id: "stroke.width",
        title: "Make it narrower, not thinner",
        minutes: 7,
        at: 710,
        goal: "Add width axes when the letters ask for them.",
        ideas: [
          "In the video this axis comes late, when the arches of the n turn out too wide. That is a good way to work: add an axis when a letter needs it, not in advance.",
          "Adding an axis later is safe. Existing letters keep their look, because the new slider starts at its default.",
          "Curves and their handles have to move together. Otherwise the round part becomes pointed when it gets narrower.",
        ],
        scene: { letter: "n", axes: WIDTHS },
        note: "Click a stroke of the n and make it narrower. The thickness stays the same.",
        howto: [
          {
            text: "Add width_left and width_right with a source for each.",
          },
          {
            text: "Use the Pointer Tool (scaling) in the toolbar to move the side of the stroke. It moves the handles in proportion, so the curve stays round.",
          },
        ],
        quiz: {
          question:
            "You add a width axis after six letters are finished. What do they do?",
          options: [
            {
              text: "They stay exactly as they were",
              correct: true,
              why: "Right. Each letter uses the default of the new axis until you change it.",
            },
            {
              text: "They all become narrower",
              why: "Only if the default itself is narrower than before. A new axis does not change the default.",
            },
            {
              text: "They have to be built again",
              why: "No. They keep their reference to the stroke and all settings you gave them.",
            },
          ],
        },
        mistakes: [
          "Making ten axes on the first day. Each one is another source to keep correct.",
        ],
      },
    ],
  },
  {
    id: "letters",
    title: "Build the letters",
    lessons: [
      {
        id: "letters.o",
        title: "The o: make two halves meet",
        minutes: 8,
        at: 245,
        goal: "Join two copies without a step in the outline.",
        ideas: [
          "The o is the stroke, and the same stroke turned around. Where the halves meet, both ends must have the same thickness.",
          "Turning swaps left and right. The left end of the lower half meets the right end of the upper half. So weight_left of the one belongs with weight_right of the other.",
          "Check each join zoomed in. A step of three units is easy to miss at normal size, and shows as soon as the letter is set large.",
        ],
        scene: { letter: "o", axes: [...WEIGHTS, ...WIDTHS] },
        note: "Change a weight in one half and see the step appear where they meet.",
        howto: [
          {
            text: "Add the component to your o. Copy and paste it, then turn the copy with Flip Horizontally and Flip Vertically in the Transformation panel.",
          },
          {
            text: "Move the copy until the ends touch. Use the same numbers on both sides of each join.",
          },
        ],
        exercise: {
          task: "The upper half has the wrong weights. Click it, and make both joins fit. The thick side stays thick.",
          letter: "o",
          axes: WEIGHTS,
          start: { 1: { weight_left: 70, weight_right: 10 } },
          solution: { 1: { weight_left: 10, weight_right: 70 } },
          joins: [
            [
              [0, "left"],
              [1, "right"],
            ],
            [
              [0, "right"],
              [1, "left"],
            ],
          ],
          keep: [{ stroke: 0, axis: "weight_left", atLeast: 50 }],
          hint: "In the turned half, weight_right is on the left side of the letter.",
        },
        mistakes: [
          "Setting weight_left on both halves. In the turned copy that is the other side of the letter.",
        ],
      },
      {
        id: "letters.an",
        title: "From o to a to n",
        minutes: 12,
        at: 430,
        goal: "Make a new letter by copying the last one.",
        ideas: [
          "Do not start each letter from nothing. The a is the o with a stem on the right. The n uses strokes you have set already, in another order.",
          "Copying brings the weights, the slant and the joins with it. You only change what makes this letter different.",
          "The n here has three strokes: a stem that begins with a hairline, an arch that comes out of it, and a last turn that leads to the next letter.",
          "The arch should leave the stem low, at about halfway. An arch that starts at the top looks stuck on.",
        ],
        scene: { letter: "a", axes: [...STEMS, "height_right", ...WEIGHTS] },
        note: "The third stroke makes the a. Click it and lower stem_left to see how close the a is to an o.",
        howto: [
          {
            text: "Select everything in your o, copy it, and paste it in the empty a. Add one more component for the stem and the connection.",
          },
          {
            text: "Copy the a into the n. Turn, remove and move strokes until the n is there.",
          },
          {
            text: "Set the spacing of each letter straight away, so that you judge them as a word.",
            action: "text:onana",
          },
        ],
        exercise: {
          task: "Finish the n. The first stroke has no stem, and the last one has the wrong weight. Match the grey shape.",
          letter: "n",
          axes: ["weight_left", "height_right", "stem_left"],
          start: { 0: { stem_left: 0 }, 2: { weight_left: 10 } },
          solution: { 0: { stem_left: 250 }, 2: { weight_left: 70 } },
          hint: "The stem runs from half the x-height down to the baseline, which is 250 units. The heavy weight is 70 everywhere.",
          tolerance: 10,
        },
        mistakes: [
          "Judging a letter alone. Put it between an n and an o, where wrong weight and spacing show up.",
        ],
      },
      {
        id: "letters.rtf",
        title: "The r, t and f",
        minutes: 10,
        at: 771,
        goal: "Use the extremes of your sliders, and know when to draw something new.",
        ideas: [
          "The r is an n that stops early. Its last stroke becomes a short, heavy end. The t is the last part of the a with a taller stem.",
          "The f is the stroke turned around, with a very long stem that goes below the baseline.",
          "The crossbars are plain rectangles. A shape that is used twice and never changes does not need axes.",
          "When a letter needs a value outside the range, widen the range of the part. Do not repair it in the letter.",
        ],
        scene: { letter: "f", axes: [...STEMS, "height_left", ...WEIGHTS] },
        note: "One stroke makes the whole f, apart from the bar.",
        howto: [
          {
            text: "Copy the n into the r and shorten the last stroke with its height and width sliders.",
          },
          {
            text: "Build the t and the f. Draw the bar with the rectangle tool, a hairline thick.",
          },
          {
            text: "Try all six in the workshop first, without touching your font.",
            action: "workshop:r",
          },
        ],
        exercise: {
          task: "This f is still an n arch. Give it its long stem and its short, thin hook.",
          letter: "f",
          axes: ["stem_right", "height_left", "width_left"],
          start: { 0: { stem_right: 0, height_left: 250, width_left: 140 } },
          solution: { 0: { stem_right: 750, height_left: 120, width_left: 100 } },
          hint: "The stem is 750 long. The hook has height_left 120 and width_left 100.",
          tolerance: 12,
        },
        mistakes: [
          "Forcing every shape into the one stroke. If it takes five odd settings, draw it as an outline.",
        ],
      },
    ],
  },
  {
    id: "family",
    title: "Make it a font",
    lessons: [
      {
        id: "family.weight",
        title: "A weight for the whole word",
        minutes: 12,
        at: 890,
        goal: "Connect the sliders of the parts to one Weight axis of the font.",
        ideas: [
          "Glyph axes are your private tools. A reader needs one slider called Weight. That is a font axis.",
          "Each letter gets a second source at the heavy end of that axis. In it you do not redraw anything. You select the strokes and give them heavier values.",
          "Stay consistent. If the heavy o uses 100, the heavy n uses 100. Write such numbers down.",
          "Heavier strokes can lose their joins. In the n two thick ends meet back to back, and they grow in opposite directions. So one of them has to move in the heavy source.",
        ],
        scene: { word: true, weight: true },
        note: "Drag the slider. Every letter has two sources, and Fontra's interpolation does the rest.",
        howto: [
          {
            text: "Add a Weight axis in the font info.",
            action: "fontinfo:axes-panel",
          },
          {
            text: "In a letter, move Weight to its maximum and press + under Glyph sources.",
          },
          {
            text: "Select each component and set its heavier weights in Selection Info. Then check the joins and the spacing.",
          },
        ],
        quiz: {
          question: "Which slider does somebody see who uses your finished font?",
          options: [
            {
              text: "Weight, the font axis",
              correct: true,
              why: "Right. Glyph axes stay inside, as tools for you.",
            },
            {
              text: "weight_left and weight_right",
              why: "Those belong to the part. The letters have already chosen values for them.",
            },
            {
              text: "All of them",
              why: "Only font axes are offered to the reader.",
            },
          ],
        },
        mistakes: [
          "Adding a heavy source to some letters and forgetting others. Those stay light while the rest gets heavier.",
          "Keeping the light spacing. Heavier letters need their side spaces checked again.",
        ],
      },
      {
        id: "family.finish",
        title: "Break the rules at the end",
        minutes: 8,
        at: 1020,
        goal: "Know when to turn components into outlines, and what to test before you export.",
        ideas: [
          "Some joins need a correction by hand, such as a dark spot where an arch meets a stem. You can decompose the components of one letter. They become outlines that you can edit.",
          "Do it late and only where needed. A decomposed letter no longer follows the stroke.",
          "Do it in all sources of the letter together, or the sources no longer match.",
          "Keep the version with components: save a copy of the font first. Files for readers are usually outlines anyway. A newer format can store the adjustable parts themselves, but not every program reads it yet. So test the exported font where it will be used.",
        ],
        scene: { letter: "n", axes: [...WEIGHTS, ...WIDTHS] },
        note: "Look where the arch leaves the stem. That overlap is a typical place for a last correction.",
        howto: [
          {
            text: "Switch on the pencils of all sources in the letter. Select the components, right-click and choose Decompose Components.",
          },
          {
            text: "Use Remove overlaps in the Transformation panel. Then check that all sources still match.",
            action: "myfont",
          },
        ],
        quiz: {
          question: "When is it a good moment to decompose the n?",
          options: [
            {
              text: "At the start, so that you can edit freely",
              why: "Then the n misses every improvement you make to the stroke afterwards.",
            },
            {
              text: "When the stroke is final and the n needs a correction of its own",
              correct: true,
              why: "Right. Until then the link with the stroke is worth more than the freedom.",
            },
            {
              text: "Never",
              why: "Good letters come first. A few exceptions at the end are normal.",
            },
          ],
        },
        mistakes: [
          "Decomposing the light source only. The heavy source then has other contents, and the weight axis stops working for that letter.",
        ],
      },
    ],
  },
]);
