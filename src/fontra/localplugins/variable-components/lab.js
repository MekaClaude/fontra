// lab.js — work out what a stroke looks like, with Fontra's own code.
//
// The outlines are interpolated by the same variation model as in the editor,
// so what a lesson shows is what a glyph in a font would do.

import {
  AXES,
  barContour,
  settingsOf,
  strokeGlyph,
  transformationOf,
} from "./stroke.js";

/** `core` is what Fontra gives a plug-in as `internals.core`. */
export function createLab(core) {
  const { VariableGlyph } = core.varGlyph;
  const { VariationModel, normalizeLocation } = core.varModel;
  const { VarPackedPath } = core.varPath;
  const { decomposedToTransform } = core.transform;

  const glyph = VariableGlyph.fromObject(strokeGlyph("stroke"));
  const model = new VariationModel(
    glyph.sources.map((source) => sparse(normalizeLocation(source.location, AXES)))
  );
  const deltas = model.getDeltas(
    glyph.sources.map((source) => glyph.layers[source.layerName].glyph.path)
  );

  /** The path of the stroke with these axis values. */
  function strokePath(settings) {
    return model.interpolateFromDeltas(normalizeLocation(settings, AXES), deltas);
  }

  /** The path of one placed stroke or bar of a letter. */
  function placedPath(placed, heavy = 0) {
    if (placed.bar) {
      return VarPackedPath.fromUnpackedContours([barContour(placed.bar)]);
    }
    return strokePath(settingsOf(placed, heavy)).transformed(
      decomposedToTransform(transformationOf(placed, 1, heavy))
    );
  }

  return { strokePath, placedPath };
}

const sparse = (location) =>
  Object.fromEntries(Object.entries(location).filter(([, value]) => value));

/** An SVG path description, in font units. */
export function svgPath(core, path) {
  const svg = new core.glyphSvg.SVGPath2D();
  path.drawToPath2d(svg);
  return svg.getPath();
}

const pointsOf = (path) => [...path.iterPoints()];

/** The largest distance between the same points of two versions of a letter. */
export function difference(lab, letter, target) {
  let largest = 0;
  letter.strokes.forEach((placed, index) => {
    const goal = pointsOf(lab.placedPath(target.strokes[index]));
    pointsOf(lab.placedPath(placed)).forEach((point, i) => {
      largest = Math.max(largest, Math.hypot(point.x - goal[i].x, point.y - goal[i].y));
    });
  });
  return largest;
}

// Points of the contour that drawStroke() makes: the two corners of each end.
const END_POINTS = { left: [17, 16], right: [7, 8] };

/**
 * How badly two strokes of a letter fit where they meet: the largest distance
 * between the corners of one end and the corners of the other.
 */
export function gapBetween(lab, letter, a, b, heavy = 0) {
  const [[first, firstEnd], [second, secondEnd]] = [a, b];
  const corners = (index, end) => {
    const points = pointsOf(lab.placedPath(letter.strokes[index], heavy));
    // From left to right: two ends may meet back to back.
    return END_POINTS[end].map((i) => points[i]).sort((a, b) => a.x - b.x);
  };
  const other = corners(second, secondEnd);
  return Math.max(
    ...corners(first, firstEnd).map((point, i) =>
      Math.hypot(point.x - other[i].x, point.y - other[i].y)
    )
  );
}

/** Has the learner done it? Within `tolerance` units counts. */
export function checkExercise(lab, letter, exercise, target) {
  const tolerance = exercise.tolerance ?? 6;
  const largest = exercise.joins
    ? Math.max(...exercise.joins.map(([a, b]) => gapBetween(lab, letter, a, b)))
    : difference(lab, letter, target);
  // Joining must not be solved by leaving everything thin.
  const missed = (exercise.keep || []).find(
    ({ stroke, axis, atLeast }) => settingsOf(letter.strokes[stroke])[axis] < atLeast
  );
  return { passed: largest <= tolerance && !missed, largest, missed };
}
