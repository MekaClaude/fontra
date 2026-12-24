# Layout directions: closer to Glyphs, with an infinite canvas

24 December 2026. A brainstorm, no app code changed.
Mock-ups: https://claude.ai/artifact/1XYU67sTzHkeXNRjYf35Rk (sources in `mockups/`; the letters shown are Literata, OFL).

## What the app does today

- The camera is already unlimited: `canvas-controller.js` pans freely and zooms from 0.005x to 200x.
- What sits on the canvas is one block of text. `SceneModel.buildScene()` sets every line at x = 0, one below the other.
- So the missing part is not the infinite canvas. It is being able to put several things on it, side by side.

## Three directions

**A. Canvas first (recommended).** One canvas is the home screen. It holds frames: a glyph set, words, proofs, sketches, notes. Double-click a letter and you zoom into it and edit it there, with its neighbours visible. Around it sits a Glyphs-style window: tools on top, glyph categories on the left, a stacked palette on the right, an info box under the letter, a preview strip below.
Gain: one place for everything. Cost: the largest change to the editor.

**B. Glyphs tabs with a side board.** Font tab, edit tabs, and board tabs that can also dock beside the letter.
Gain: closest to Glyphs and the lowest risk. Cost: editing and the canvas stay two separate places.

**C. The font as one map.** Letters are laid out by family around n and o, with grey for what is still to draw.
Gain: teaches a beginner what to draw next. Cost: needs a family layout for every script, and is slow to search with many glyphs.

Recommendation: build A, and offer C's map in it as a ready-made frame for beginners.

## Nothing is removed

| Today | In direction A |
| --- | --- |
| All 10 toolbar tools | Same tools and number shortcuts, fixed at the top |
| Text entry | Type directly in a word frame; its proofing options move to the frame |
| Glyph search | Search box at the top left |
| Selection info, Transformation | Top of the right palette, always visible |
| Designspace navigation | Master buttons at the top, full sliders in the palette |
| Kerning, Related glyphs, Reference font, Glyph note, Speed Punk, Brush, Pro advice, Characters | Collapsible palette sections |
| Editor settings | Settings menu |
| Plug-in panels (Cadence, Common Form, Control grid, Sketch layer, Marks, Course, Tutorials) | Collapsible palette sections; Sketch layer can also be a frame |
| Font overview and Font info | Stay as their own views |

## Build order for A

1. **New window around the current canvas.** Put it behind a setting so the present layout stays available.
2. **Several frames.** Give each text block its own origin. `LineSetter.setLine()` already receives an `{x, y}` start point. If all frames are still listed in one `positionedLines` array, selection by line and glyph index can keep working. 12 editor files and the Sketch layer plug-in read those indexes, so this is the step to test hardest.
3. **Save the board** with the font, in its custom data, as project glyph sets are today.
4. **More frame types:** glyph set, sketch, note, and a master per frame. Today all text shares one designspace location.
5. **Speed.** The drawing layers go through every glyph in the scene. A full board needs to skip frames that are off screen and simplify small letters.
6. **Beginner frames:** the n and o family map from C.

## Still open

- Is a board shared with everyone who opens the font, or personal? Suggested: shared, because it travels with the file.
- Does the app open on the canvas or on the font overview? Suggested: the canvas.
