# Variable Components

A course and a workshop about one technique: draw a single stroke with sliders
of its own, and build letters by placing it several times with different
settings. In the Fontra editor's right sidebar.

- **Course**: 13 lessons in four units, from the idea to a word with a Weight
  axis. Each has a drawing to adjust, steps for the learner's own font, and an
  exercise or a question.
- **Workshop**: the letters f, o, n, t, r and a, with every slider of every
  stroke. A finished letter can be put in the open font.
- **My font**: remarks about the glyph being edited and its parts, and a list of
  all glyphs with axes of their own.

## Source

The technique is shown in [Designing with variable components](https://www.youtube.com/watch?v=R9mSgVaH6ro)
by Black[Foundry]. The course links to the moment in the video for each step.
The text, the stroke, the letters and the exercises were made for this plug-in;
nothing is copied from the video.

## How it works

`stroke.js` describes the stroke as a Fontra glyph with nine sources, and the
letters as components of it. `lab.js` interpolates it with Fontra's own
variation model, so exercises are checked on real outlines.

Only `font-edit.js` changes the open font, after a press on a button that says
so. It adds new glyphs (`_vc.stroke`, `_vc.o` and so on), never replaces one,
and its Undo leaves alone what has been changed or used since.

## Files

| File                   | What it is                                |
| ---------------------- | ----------------------------------------- |
| `data/lessons.js`      | the lessons, and the links                |
| `stroke.js`            | the stroke and the six letters            |
| `lab.js`               | interpolate, compare, check an exercise   |
| `stage.js`             | a letter with sliders, and the word       |
| `course.js`            | walking the lessons, saving progress      |
| `font-check.js`        | remarks about parts and letters in a font |
| `font-edit.js`         | adds practice glyphs, and takes them out  |
| `panel.js`, `style.js` | the panel                                 |

Another plug-in can open a lesson:

```js
document.querySelector("variable-components-panel")?.openLesson("letters.o");
editor.toggleSidebar("variable-components", true); // when its tab is not selected
```

## Installing

A fresh installation turns it on by itself. In an existing one, add
`/localplugins/variable-components/` in the plug-in manager.

## Tests

```bash
node --test "src/fontra/localplugins/variable-components/tests/*.test.mjs"
```
