# Sketch to Release

A hands-on path from the first sketch to a released font, in the Fontra
editor's right sidebar. It is the workflow next to the Type Design School: the
School explains the subject, this plug-in carries one real font through it.

## The twelve stages

1. Write the brief
2. Sketch the control letters ("adhesion")
3. Set up the font
4. Draw eight letters, make a tiny font
5. Space the eight letters
6. Finish the lowercase
7. Capitals, figures and punctuation
8. Proof, then kern
9. Accents and languages
10. Add a second weight (optional)
11. Name it and prepare the files
12. Test and release

The order is deliberate. The learner has a working font of eight letters by
stage four and spaces it before drawing more, so mistakes are found while there
are eight letters to repair and not eighty.

Every stage has a few things to know, steps with buttons that act in the editor,
a short drill, checks on the open font, a checklist, common mistakes, links into
the Type Design School, and books, courses and tutorials that go further.

## Live checks

The checks read the open font and never change it.

- **Done**: it is there, or it is right.
- **To do**: something is missing. The stage is not finished yet.
- **Look**: worth a look. Most design rules have exceptions, so this is advice
  and does not hold a stage back.

They read the default source. Overshoot and spacing advice suits upright Latin
designs with ordinary proportions; a deliberate exception is fine.

## Progress

Ticks and the brief are kept for each font, in the browser's local storage under
`fontra.sketch-to-release.v1`. The School's own progress is not touched.

## The library

`data/library.json` holds links with a one-line reason for each. The lessons are
original text; nothing is copied from the works listed. The links were checked
on the date in `checked`. A few sites refuse automated checks; those addresses
came from search results.

## Turning it on

A fresh installation enables it by itself. An existing one keeps its own list of
plug-ins, so add `/localplugins/sketch-to-release/` in the plug-in manager.

## Files

| File | What it is |
|---|---|
| `data/path.json` | the stages |
| `data/library.json` | the books, courses, tutorials and tools |
| `path.js` | validation, progress, library filters |
| `checks.js` | the checks, on a plain snapshot of the font |
| `snapshot.js` | reads that snapshot from the open font |
| `sheet.js` | the printable sketch sheet |
| `panel.js` | the panel |

## Tests

```bash
node --test "src/fontra/localplugins/sketch-to-release/tests/*.test.mjs"
```
