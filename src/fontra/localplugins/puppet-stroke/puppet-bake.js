// Bake puppet strokes into a glyph's outlines.
//
// The edit pattern is the one the fontra-umarks and cadence-spacer plugins
// use against the live editor: recover the path class from an existing
// layer path's prototype (the recording proxy hides the constructor, the
// prototype gives it back), build with fromUnpackedContours, and commit
// through editNamedGlyphAndRecordChanges so the whole bake is ONE undo
// step. Each stroke contributes one closed contour; overlapping strokes
// are appended, not unioned (POC scope — the core tool will union joins).

import { strokeToContour } from "./puppet-geometry.js";

function pathClass(path) {
  const PathClass = path ? Object.getPrototypeOf(path)?.constructor : null;
  return typeof PathClass?.fromUnpackedContours === "function" ? PathClass : null;
}

/** Bake-ready contours for every stroke of a glyph (skips degenerate ones). */
export function contoursForStrokes(strokes) {
  const contours = [];
  for (const stroke of strokes || []) {
    const contour = strokeToContour(stroke.points, {
      capStart: stroke.capStart,
      capEnd: stroke.capEnd,
    });
    if (contour) contours.push(contour);
  }
  return contours;
}

/**
 * Append the baked contours of `strokes` to every layer of `glyphName`.
 * Returns {ok, message, contourCount} — never throws for the expected
 * refusals (read-only font, no usable strokes, no path class reachable).
 */
export async function bakeStrokes(editor, glyphName, strokes) {
  const sceneController = editor?.sceneController;
  const fontController = editor?.fontController;
  if (!sceneController || !glyphName) {
    return { ok: false, message: "No glyph is open for editing." };
  }
  if (fontController?.readOnly) {
    return { ok: false, message: "The font is read-only — nothing was baked." };
  }
  const contours = contoursForStrokes(strokes);
  if (!contours.length) {
    return { ok: false, message: "No stroke with at least two dots to bake yet." };
  }

  let appendedTo = 0;
  await sceneController.editNamedGlyphAndRecordChanges(glyphName, (variableGlyph) => {
    for (const layer of Object.values(variableGlyph.layers || {})) {
      const layerGlyph = layer?.glyph;
      const PathClass = pathClass(layerGlyph?.path);
      if (!PathClass || typeof layerGlyph.path.appendPath !== "function") continue;
      const built = PathClass.fromUnpackedContours(contours);
      layerGlyph.path.appendPath(built);
      appendedTo++;
    }
    return `Bake puppet strokes into ${glyphName}`;
  });

  if (!appendedTo) {
    return { ok: false, message: "Could not reach this glyph's path class — nothing was baked." };
  }
  return {
    ok: true,
    contourCount: contours.length,
    message: `Baked ${contours.length} stroke${contours.length === 1 ? "" : "s"} into ${glyphName} (${appendedTo} layer${appendedTo === 1 ? "" : "s"}). Undo once to revert.`,
  };
}
