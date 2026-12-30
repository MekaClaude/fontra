# Type Revival

A course about bringing an old typeface back as a digital font, and the tools it
needs. In the Fontra editor's sidebar, in English and French.

- **Course**: 16 lessons in five units: choose a source, read the scan, draw,
  set text, release. Each ends with a question or an exercise on a real page.
- **Light table**: choose letters on a scanned page and put them behind your
  glyphs, all at one scale and on the baseline. Two alphabets are ready to use.
  For another scan, give two points on the baseline and the top of an x.
  Letters that need to be cut out by hand go through the page Font > Images, and
  the course says when to use which.
- **Revival file**: notes about the source for each font, and checks that read
  the open font.

The app's language decides the language of the panel. French shows French, and
every other language shows English.

## Sources

The two pages are by the Caslon foundry and in the public domain. See
[images/README.md](images/README.md). The books, courses and laws that the
lessons are based on are listed in `data/lessons.js` and linked in the course.
The text is original.

## How it works

`scan.js` finds letters in the pixels, measures stems and computes where a
picture goes. It does not need a browser, so the tests cover it.

Only `font-edit.js` changes the open font, after a press on a button that says
so. It adds a background picture to the default source of a glyph. It never
touches an outline or a width. A missing glyph is added, empty except for the
picture. Undo puts back the picture that was there before, and leaves alone what
has been changed since. Pictures are not exported with the font.

A scan that you open stays in memory and is never sent anywhere. Notes and
progress are in the browser's local storage.

## Files

| File                   | What it is                                      |
| ---------------------- | ----------------------------------------------- |
| `data/lessons.js`      | the lessons and their sources, in two languages |
| `data/samples.js`      | where each letter stands in the two pages       |
| `scan.js`              | find, measure and place letters                 |
| `picture.js`           | open pages, cut letters out                     |
| `scenes.js`            | pictures to play with, and the exercises        |
| `bench.js`             | the light table                                 |
| `file.js`              | the revival file and the checks                 |
| `font-edit.js`         | puts pictures behind glyphs, and undoes it      |
| `course.js`            | walking the lessons, saving progress            |
| `i18n.js`              | English and French                              |
| `panel.js`, `style.js` | the panel                                       |

The checks read the font with `../sketch-to-release/snapshot.js`.

Another plug-in can open a lesson:

```js
document.querySelector("type-revival-panel")?.openLesson("draw.place");
editor.toggleSidebar("type-revival", true); // when its tab is not selected
```

## Tests

```bash
node --test "src/fontra/localplugins/type-revival/tests/*.test.mjs"
```
