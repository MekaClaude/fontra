# OpenType Features

A course and workshop for OpenType features, in the Fontra editor's right
sidebar. It is a companion to the Type Design School (the theory of type
design) and Sketch to Release (the way through one font).

- **Course**: 26 lessons in seven units, from "what is a feature" to testing a
  release. Each has a live example, steps for the learner's own font, and an
  exercise or a question.
- **Reference**: the features a Latin type designer meets, with a line of code,
  the glyph-name suffix the app understands, and the CSS.
- **My font**: the features that work in the open font, glyphs that are named
  for a feature nobody wrote yet, and errors in the code in plain words.

## How it works

The examples are real. `lab.js` compiles code with Fontra's own
`ShaperController.buildShaperFont` and shapes text with Fontra's HarfBuzz
shaper, on a font made of plain data. So exercises are checked by what the code
does, not by what it looks like.

`demo-font.js` is a one-line alphabet drawn for this course. It has the small
capitals, old-style figures, swashes and accents that a new font lacks.

Only one thing changes the open font: **Add this code to my font**. It first
compiles the whole result on a copy, puts the code under the existing code (and
above the part generated from glyph names), and offers Undo.

## Files

| File                   | What it is                                       |
| ---------------------- | ------------------------------------------------ |
| `data/lessons.js`      | the lessons: original text, examples, exercises  |
| `data/features.js`     | the reference, and links for further reading     |
| `demo-font.js`         | the practice font                                |
| `lab.js`               | compile, shape and check; read the open font     |
| `fea.js`               | feature code as text: insert, explain, list tags |
| `course.js`            | walking the lessons, saving progress             |
| `playground.js`        | the code box with its live result                |
| `panel.js`, `style.js` | the panel                                        |

## Adding a lesson

Add it to `data/lessons.js`. The tests compile every example and solution, and
make sure that the starting code of an exercise does not pass already.

Another plug-in can open a lesson:

```js
document.querySelector("opentype-course-panel")?.openLesson("letters.liga");
editor.toggleSidebar("opentype-course", true); // when its tab is not selected
```

## Installing

A fresh installation turns it on by itself. In an existing one, add
`/localplugins/opentype-course/` in the plug-in manager.

## Tests

```bash
node --test "src/fontra/localplugins/opentype-course/tests/*.test.mjs"
```
