/**
 * stroke-expand — give a drawn line a weight, and turn it into an outline.
 *
 * The weight lives on the points of a contour, as a point attribute:
 *
 *   point.attrs["fontra.stroke"] = { weight, cap, join }
 *
 * Every point of the contour carries the same value, so it survives point
 * deletion, contour reordering, copy/paste and undo. The contour itself stays
 * the line the designer drew, until it gets converted.
 *
 * `expandContours()` takes the same contour from several layers (masters) at
 * once, and takes every structural decision (curve subdivision, join type,
 * corner trimming) for all of them together. The results therefore have the
 * same point structure, and keep interpolating.
 *
 * Exporting a font uses the Python version of this, src/fontra/core/strokeexpand.py.
 * After changing the geometry here, change it there too, and run
 * scripts/rebuild-stroke-expand-test-data.mjs.
 */
import { VarPackedPath } from "./var-path.js";

export const STROKE_ATTR = "fontra.stroke";
export const STROKE_CAPS = ["butt", "round", "square"];
export const STROKE_JOINS = ["miter", "round", "bevel"];
export const STROKE_WEIGHT_MIN = 1;
export const STROKE_WEIGHT_MAX = 1000;
export const DEFAULT_STROKE = { weight: 80, cap: "butt", join: "miter" };

const MITER_LIMIT = 4;
const FIT_TOLERANCE = 0.5; // font units
const MAX_SUBDIVISIONS = 4;
const FIT_SAMPLES = 12;
const FLATTEN_STEPS = 24;
const SMOOTH_COS = Math.cos((4 * Math.PI) / 180);
const EPSILON = 1e-6;

// ---------------------------------------------------------------- attributes

export function normalizeStroke(stroke) {
  const weight = Number(stroke?.weight);
  if (!Number.isFinite(weight)) {
    return undefined;
  }
  return {
    weight: Math.min(STROKE_WEIGHT_MAX, Math.max(STROKE_WEIGHT_MIN, weight)),
    cap: STROKE_CAPS.includes(stroke.cap) ? stroke.cap : DEFAULT_STROKE.cap,
    join: STROKE_JOINS.includes(stroke.join) ? stroke.join : DEFAULT_STROKE.join,
  };
}

export function getContourStroke(path, contourIndex) {
  const attributes = path.pointAttributes;
  if (!attributes) {
    return undefined;
  }
  const start = contourIndex ? path.contourInfo[contourIndex - 1].endPoint + 1 : 0;
  const end = path.contourInfo[contourIndex].endPoint;
  for (let i = start; i <= end; i++) {
    const stroke = attributes[i]?.[STROKE_ATTR];
    if (stroke) {
      return normalizeStroke(stroke);
    }
  }
  return undefined;
}

/** Set the stroke of a contour; `stroke` undefined or null removes it. */
export function setContourStroke(path, contourIndex, stroke) {
  const normalized = stroke ? normalizeStroke(stroke) : undefined;
  const contour = path.getUnpackedContour(contourIndex);
  contour.points = contour.points.map((point) => {
    const { attrs, ...newPoint } = point;
    const { [STROKE_ATTR]: _, ...newAttrs } = attrs || {};
    if (normalized) {
      newAttrs[STROKE_ATTR] = { ...normalized };
    }
    return Object.keys(newAttrs).length ? { ...newPoint, attrs: newAttrs } : newPoint;
  });
  replaceContour(path, contourIndex, [contour]);
}

export function getStrokedContourIndices(path) {
  if (!path.pointAttributes) {
    return [];
  }
  return path.contourInfo
    .map((_, i) => i)
    .filter((i) => getContourStroke(path, i) !== undefined);
}

function replaceContour(path, contourIndex, unpackedContours) {
  // Go through delete/insert, as those are what the change recorder knows
  const packed = VarPackedPath.fromUnpackedContours(unpackedContours);
  path.deleteContour(contourIndex);
  unpackedContours.forEach((_, i) =>
    path.insertContour(contourIndex + i, packed.getContour(i))
  );
}

/**
 * Replace stroked contours with their outlines, in all `paths` (one per layer).
 * Without `contourIndices`, all stroked contours are converted.
 * Returns the indices of the new contours.
 */
export function convertStrokesToShapes(paths, contourIndices = undefined) {
  const primary = paths[0];
  const indices = (contourIndices ?? getStrokedContourIndices(primary)).filter(
    (i) => i < primary.numContours && getContourStroke(primary, i)
  );
  const newIndices = [];
  let shift = 0;
  for (const index of [...indices].sort((a, b) => a - b)) {
    const contourIndex = index + shift;
    const fallbackStroke = getContourStroke(primary, contourIndex);
    const targets = paths.filter((path) => contourIndex < path.numContours);
    const contours = targets.map((path) => path.getUnpackedContour(contourIndex));
    const strokes = targets.map(
      (path) => getContourStroke(path, contourIndex) ?? fallbackStroke
    );
    const results = expandContours(contours, strokes);
    if (!results[0].length) {
      continue; // Nothing to show for it (a lone point): leave the line alone
    }
    targets.forEach((path, i) => replaceContour(path, contourIndex, results[i]));
    results[0].forEach((_, i) => newIndices.push(contourIndex + i));
    shift += results[0].length - 1;
  }
  return newIndices;
}

/** The outline of a single stroked contour, as VarPackedPath */
export function strokeOutlinePath(path, contourIndex, stroke) {
  stroke = stroke ?? getContourStroke(path, contourIndex);
  if (!stroke) {
    return new VarPackedPath();
  }
  const [contours] = expandContours([path.getUnpackedContour(contourIndex)], [stroke]);
  return VarPackedPath.fromUnpackedContours(contours);
}

// ----------------------------------------------------------------- expansion

export function expandContours(contours, strokes) {
  strokes = strokes.map(normalizeStroke);
  const masters = contours.map((contour, i) => ({
    segments: getSegments(contour),
    halfWeight: strokes[i].weight / 2,
  }));
  const structure = (m) => m.segments.map((s) => s.length).join();
  const compatible = contours.every(
    (contour, i) =>
      contour.isClosed === contours[0].isClosed &&
      structure(masters[i]) === structure(masters[0])
  );
  if (contours.length > 1 && !compatible) {
    // These don't interpolate to begin with; do each on its own
    return contours.map((contour, i) => expandContours([contour], [strokes[i]])[0]);
  }
  const { cap, join } = strokes[0];
  const isClosed = contours[0].isClosed;

  dropZeroLengthSegments(masters);

  if (!masters[0].segments.length) {
    return contours.map((contour, i) =>
      cap === "round" && contour.points.length === 1
        ? [makeCircle(contour.points[0], masters[i].halfWeight)]
        : []
    );
  }

  for (const master of masters) {
    master.tangents = master.segments.map(getEndTangents);
  }

  const left = buildSide(masters, 1, join, isClosed);
  const right = buildSide(masters, -1, join, isClosed);

  if (!isClosed) {
    const rings = masters.map((master, i) => {
      const start = master.segments[0][0];
      const end = master.segments.at(-1).at(-1);
      const startDirection = scale(master.tangents[0][0], -1);
      const endDirection = master.tangents.at(-1)[1];
      return [
        ...left[i],
        ...makeCap(end, endDirection, master.halfWeight, cap),
        ...right[i].reverse(),
        ...makeCap(start, startDirection, master.halfWeight, cap),
      ];
    });
    return finishRings([rings], () => true);
  }

  // Closed: the side enclosing the largest area is the outside
  const leftIsOuter = Math.abs(ringArea(left[0])) >= Math.abs(ringArea(right[0]));
  const outer = leftIsOuter ? left : right;
  const inner = leftIsOuter ? right : left;
  // If the weight fills up the counter, the inner ring turns inside out
  const collapsed = masters.every(
    (master, i) => ringArea(inner[i]) * ringArea(outer[i]) <= 0
  );
  return finishRings(collapsed ? [outer] : [outer, inner], (i) => i === 0);
}

/** Round, orient and mark smooth points. `rings`: per ring, per master */
function finishRings(rings, isCounterClockwise) {
  const result = rings[0].map(() => []);
  rings.forEach((masterRings, ringIndex) => {
    const reverse = ringArea(masterRings[0]) > 0 !== isCounterClockwise(ringIndex);
    masterRings = masterRings.map((ring) =>
      (reverse ? [...ring].reverse() : ring).map((point) => ({
        ...point,
        x: Math.round(point.x),
        y: Math.round(point.y),
      }))
    );

    // Leave out points that landed on their neighbor, if they did in all masters
    const isDuplicate = masterRings[0].map((point, i) =>
      masterRings.every((ring) => {
        const next = ring[(i + 1) % ring.length];
        return (
          !ring[i].type && !next.type && ring[i].x === next.x && ring[i].y === next.y
        );
      })
    );
    masterRings = masterRings.map((ring) => ring.filter((_, i) => !isDuplicate[i]));

    const isSmooth = masterRings[0].map((_, i) =>
      masterRings.every((ring) => isSmoothPoint(ring, i))
    );
    masterRings.forEach((ring, masterIndex) => {
      // Start on an on-curve point
      const points = ring.map(({ x, y, type }, i) => {
        const point = { x, y };
        if (type) {
          point.type = type;
        } else if (isSmooth[i]) {
          point.smooth = true;
        }
        return point;
      });
      while (points.length && points[0].type) {
        points.push(points.shift());
      }
      result[masterIndex].push({ points, isClosed: true });
    });
  });
  return result;
}

function isSmoothPoint(ring, index) {
  const point = ring[index];
  const prev = ring.at(index - 1);
  const next = ring[(index + 1) % ring.length];
  if (point.type || (!prev.type && !next.type)) {
    return false;
  }
  const a = normalize(sub(point, prev));
  const b = normalize(sub(next, point));
  return !!a && !!b && dot(a, b) > SMOOTH_COS;
}

// ------------------------------------------------------------------ segments

/** Contour -> list of lines (2 points) and cubics (4 points) */
function getSegments(contour) {
  const path = VarPackedPath.fromUnpackedContours([
    { points: trimDanglingHandles(contour), isClosed: contour.isClosed },
  ]);
  const segments = [];
  if (path.numPoints < 2) {
    return segments;
  }
  for (const { points } of path.iterContourDecomposedSegments(0)) {
    if (points.length === 3) {
      const [a, b, c] = points;
      segments.push([a, lerp(a, b, 2 / 3), lerp(c, b, 2 / 3), c]);
    } else if (points.length === 2 || points.length === 4) {
      segments.push(points.map(({ x, y }) => ({ x, y })));
    }
  }
  return segments;
}

function trimDanglingHandles({ points, isClosed }) {
  // While drawing with the pen, an open contour can end in a handle
  if (isClosed) {
    return points;
  }
  let start = 0;
  let end = points.length;
  while (start < end && points[start].type) {
    start++;
  }
  while (end > start && points[end - 1].type) {
    end--;
  }
  return points.slice(start, end);
}

function dropZeroLengthSegments(masters) {
  const isDegenerate = (points) =>
    points.every((point) => distance(point, points[0]) < EPSILON);
  const keep = masters[0].segments.map(
    (_, i) => !masters.every((master) => isDegenerate(master.segments[i]))
  );
  for (const master of masters) {
    master.segments = master.segments.filter((_, i) => keep[i]);
  }
}

function getEndTangents(points) {
  const reversed = [...points].reverse();
  const start = firstDirection(points) ?? { x: 1, y: 0 };
  const end = firstDirection(reversed);
  return [start, end ? scale(end, -1) : start];
}

function firstDirection(points) {
  for (const point of points.slice(1)) {
    const direction = normalize(sub(point, points[0]));
    if (direction) {
      return direction;
    }
  }
}

// --------------------------------------------------------------------- sides

/**
 * Offset the whole contour to one side. Returns a list of points per master,
 * in the direction of the original contour.
 */
function buildSide(masters, side, join, isClosed) {
  const numSegments = masters[0].segments.length;

  // chains[masterIndex][segmentIndex]: list of pieces, each 2 or 4 points
  const chains = masters.map(() => []);
  for (let i = 0; i < numSegments; i++) {
    const pieces = offsetSegments(masters, i, side);
    pieces.forEach((p, m) => chains[m].push(p));
  }

  const joins = []; // per join, per master: list of points between the pieces
  for (let i = 0; i < numSegments; i++) {
    const next = (i + 1) % numSegments;
    joins.push(
      i === numSegments - 1 && !isClosed
        ? null
        : makeJoin(masters, chains, i, next, side, join)
    );
  }

  return chains.map((chain, m) => {
    const points = [];
    chain.forEach((pieces, i) => {
      const skipStart = joins[(i || numSegments) - 1]?.replacesStart;
      const skipEnd = joins[i]?.replacesEnd;
      pieces.forEach((piece, j) => {
        if (j === 0 && !skipStart) {
          points.push(piece[0]);
        }
        for (const handle of piece.slice(1, -1)) {
          points.push({ ...handle, type: "cubic" });
        }
        if (j < pieces.length - 1 || !skipEnd) {
          points.push(piece.at(-1));
        }
      });
      if (joins[i]) {
        points.push(...joins[i].points[m]);
      }
    });
    return points;
  });
}

function makeJoin(masters, chains, i, next, side, join) {
  const count = masters.length;
  const range = [...Array(count).keys()];
  const corners = masters.map((master) => {
    const a = master.tangents[i][1];
    const b = master.tangents[next][0];
    const d = master.halfWeight * side;
    return {
      pivot: master.segments[next][0],
      a,
      b,
      d,
      isSmooth: dot(a, b) > SMOOTH_COS,
      isOuter: cross(a, b) * side < 0,
    };
  });
  const isLine = (index) => masters[0].segments[index].length === 2;
  const offsetPoint = (corner, tangent) =>
    add(corner.pivot, scale(leftNormal(tangent), corner.d));

  const miterPoint = ({ pivot, a, b, d }) => {
    const bisector = add(leftNormal(a), leftNormal(b));
    return add(pivot, scale(bisector, d / (1 + dot(a, b))));
  };

  if (corners.every((corner) => corner.isSmooth)) {
    return {
      points: corners.map((corner) => [miterPoint(corner)]),
      replacesStart: true,
      replacesEnd: true,
    };
  }

  if (corners.every((corner) => corner.isOuter)) {
    const canMiter = corners.every(
      // miter length / weight = 1 / sin(angle / 2)
      ({ a, b }) => Math.sqrt(2 / Math.max(EPSILON, 1 + dot(a, b))) <= MITER_LIMIT
    );
    if (join === "miter" && canMiter) {
      return {
        points: corners.map((corner) => [miterPoint(corner)]),
        replacesEnd: isLine(i),
        replacesStart: isLine(next),
      };
    }
    if (join === "round") {
      const wide = corners.some(({ a, b }) => dot(a, b) < -EPSILON);
      return {
        points: corners.map((corner) => {
          const start = scale(leftNormal(corner.a), corner.d);
          const end = scale(leftNormal(corner.b), corner.d);
          return arcPoints(corner.pivot, start, end, corner.a, wide);
        }),
      };
    }
    return { points: range.map(() => []) };
  }

  if (corners.every((corner) => !corner.isOuter)) {
    // Trim both pieces to where they meet
    const trim = i === next ? null : findTrim(chains, i, next);
    if (trim) {
      trim.hits.forEach(({ t1, t2, point }, m) => {
        // What lies between the intersection and the corner goes
        chains[m][i].length -= trim.skipBefore;
        chains[m][next].splice(0, trim.skipAfter);
        const before = splitPiece(chains[m][i].at(-1), t1)[0];
        const after = splitPiece(chains[m][next][0], t2)[1];
        before[before.length - 1] = point;
        after[0] = point;
        chains[m][i][chains[m][i].length - 1] = before;
        chains[m][next][0] = after;
      });
      return { points: range.map(() => []), replacesStart: true };
    }
    // They don't meet (a segment is shorter than the stroke is wide). Going
    // through the pivot keeps the loop inside the filled area.
    return { points: corners.map((corner) => [{ ...corner.pivot }]) };
  }

  // The masters disagree about which way the corner goes
  return { points: corners.map((corner) => [offsetPoint(corner, corner.a)]) };
}

// ------------------------------------------------------------- curve offsets

/** Offset segment `index` of all masters; same number of pieces for each */
function offsetSegments(masters, index, side) {
  if (masters[0].segments[index].length === 2) {
    return masters.map(({ segments, tangents, halfWeight }) => {
      const offset = scale(leftNormal(tangents[index][0]), halfWeight * side);
      return [segments[index].map((point) => add(point, offset))];
    });
  }
  let pieces;
  for (let n = 1; n <= MAX_SUBDIVISIONS; n++) {
    let worst = 0;
    pieces = masters.map(({ segments, tangents, halfWeight }) => {
      const { result, error } = offsetCubic(
        segments[index],
        tangents[index],
        halfWeight * side,
        n
      );
      worst = Math.max(worst, error);
      return result;
    });
    if (worst <= FIT_TOLERANCE) {
      break;
    }
  }
  return pieces;
}

function offsetCubic(points, [startTangent, endTangent], d, n) {
  const tangentAt = (t) => {
    if (t <= 0) {
      return startTangent;
    } else if (t >= 1) {
      return endTangent;
    }
    return normalize(cubicDerivative(points, t)) ?? startTangent;
  };
  const offsetAt = (t) =>
    add(cubicPoint(points, t), scale(leftNormal(tangentAt(t)), d));

  const result = [];
  let error = 0;
  for (let i = 0; i < n; i++) {
    const t0 = i / n;
    const t1 = (i + 1) / n;
    const samples = [];
    for (let j = 0; j <= FIT_SAMPLES; j++) {
      samples.push(offsetAt(t0 + ((t1 - t0) * j) / FIT_SAMPLES));
    }
    const fit = fitHandles(samples, tangentAt(t0), tangentAt(t1));
    result.push(fit.points);
    error = Math.max(error, fit.error);
  }
  return { result, error };
}

/**
 * Least squares fit of a cubic with fixed end points and end tangents, which
 * leaves two unknowns: the handle lengths.
 */
function fitHandles(samples, startTangent, endTangent) {
  const p0 = samples[0];
  const p3 = samples.at(-1);
  const u = [0];
  for (let i = 1; i < samples.length; i++) {
    u.push(u[i - 1] + distance(samples[i], samples[i - 1]));
  }
  const length = u.at(-1);
  if (length < EPSILON) {
    return { points: [p0, p0, p3, p3], error: 0 };
  }
  let params = u.map((v) => v / length);
  let best;
  for (let iteration = 0; iteration < 5; iteration++) {
    let aa = 0;
    let ab = 0;
    let bb = 0;
    let ax = 0;
    let bx = 0;
    const tangentDot = -dot(startTangent, endTangent);
    params.forEach((t, i) => {
      const s = 1 - t;
      const b1 = 3 * s * s * t;
      const b2 = 3 * s * t * t;
      const base = add(scale(p0, s * s * s + b1), scale(p3, t * t * t + b2));
      const rest = sub(samples[i], base);
      aa += b1 * b1;
      bb += b2 * b2;
      ab += b1 * b2 * tangentDot;
      ax += b1 * dot(startTangent, rest);
      bx -= b2 * dot(endTangent, rest);
    });
    const det = aa * bb - ab * ab;
    let alpha = det > EPSILON ? (ax * bb - bx * ab) / det : length / 3;
    let beta = det > EPSILON ? (aa * bx - ab * ax) / det : length / 3;
    // Never let a handle flip or run away: that is where the inside of a tight
    // bend folds over itself
    alpha = clamp(alpha, 0, length);
    beta = clamp(beta, 0, length);
    const points = [
      p0,
      add(p0, scale(startTangent, alpha)),
      add(p3, scale(endTangent, -beta)),
      p3,
    ];
    // Project the samples on the curve, for the error and the next round
    params = params.map((t, i) => projectOnCubic(points, samples[i], t));
    const error = Math.max(
      ...params.map((t, i) => distance(cubicPoint(points, t), samples[i]))
    );
    if (!best || error < best.error) {
      best = { points, error };
    }
    if (error < FIT_TOLERANCE / 10) {
      break;
    }
  }
  return best;
}

function projectOnCubic(points, target, t) {
  if (t <= 0 || t >= 1) {
    return t;
  }
  for (let i = 0; i < 2; i++) {
    const delta = sub(cubicPoint(points, t), target);
    const derivative = cubicDerivative(points, t);
    const denominator = dot(derivative, derivative);
    if (denominator < EPSILON) {
      break;
    }
    t = clamp(t - dot(delta, derivative) / denominator, 0, 1);
  }
  return t;
}

// ------------------------------------------------------------- intersections

/**
 * Find where the offsets of two segments meet, starting at the corner. It has
 * to be on the same pieces in all masters, to keep them compatible.
 */
function findTrim(chains, i, next) {
  const numBefore = chains[0][i].length;
  const numAfter = chains[0][next].length;
  for (let skip = 0; skip <= numBefore + numAfter - 2; skip++) {
    for (let skipBefore = 0; skipBefore <= skip; skipBefore++) {
      const skipAfter = skip - skipBefore;
      if (skipBefore >= numBefore || skipAfter >= numAfter) {
        continue;
      }
      const hits = [];
      for (const chain of chains) {
        const hit = intersectPieces(
          chain[i][numBefore - 1 - skipBefore],
          chain[next][skipAfter]
        );
        if (!hit) {
          break;
        }
        hits.push(hit);
      }
      if (hits.length === chains.length) {
        return { hits, skipBefore, skipAfter };
      }
    }
  }
  return null;
}

function intersectPieces(piece1, piece2) {
  if (piece1.length === 2 && piece2.length === 2) {
    const d1 = sub(piece1[1], piece1[0]);
    const d2 = sub(piece2[1], piece2[0]);
    const denominator = cross(d1, d2);
    if (Math.abs(denominator) < EPSILON) {
      return null;
    }
    const delta = sub(piece2[0], piece1[0]);
    const t1 = cross(delta, d2) / denominator;
    const t2 = cross(delta, d1) / denominator;
    return inUnitRange(t1) && inUnitRange(t2)
      ? { t1, t2, point: add(piece1[0], scale(d1, t1)) }
      : null;
  }

  const curve1 = toCubic(piece1);
  const curve2 = toCubic(piece2);
  const candidates = roughIntersections(curve1, curve2)
    .map(([t1, t2]) => refineIntersection(curve1, curve2, t1, t2))
    .filter((hit) => hit);
  // The one closest to the corner
  candidates.sort((a, b) => 1 - a.t1 + a.t2 - (1 - b.t1 + b.t2));
  return candidates[0] ?? null;
}

/** Intersect the curves as polylines; returns pairs of approximate t values */
function roughIntersections(curve1, curve2) {
  const flatten = (curve) =>
    Array.from({ length: FLATTEN_STEPS + 1 }, (_, i) =>
      cubicPoint(curve, i / FLATTEN_STEPS)
    );
  const points1 = flatten(curve1);
  const points2 = flatten(curve2);
  const hits = [];
  for (let i = 0; i < FLATTEN_STEPS; i++) {
    const p = points1[i];
    const dp = sub(points1[i + 1], p);
    for (let j = 0; j < FLATTEN_STEPS; j++) {
      const q = points2[j];
      const dq = sub(points2[j + 1], q);
      const denominator = cross(dp, dq);
      if (Math.abs(denominator) < EPSILON) {
        continue;
      }
      const delta = sub(q, p);
      const t1 = cross(delta, dq) / denominator;
      const t2 = cross(delta, dp) / denominator;
      if (inUnitRange(t1) && inUnitRange(t2)) {
        hits.push([(i + t1) / FLATTEN_STEPS, (j + t2) / FLATTEN_STEPS]);
      }
    }
  }
  return hits;
}

function refineIntersection(curve1, curve2, t1, t2) {
  // A few rounds of Newton turn the approximation into the exact intersection
  for (let i = 0; i < 8; i++) {
    const delta = sub(cubicPoint(curve2, t2), cubicPoint(curve1, t1));
    const d1 = cubicDerivative(curve1, t1);
    const d2 = cubicDerivative(curve2, t2);
    const denominator = cross(d1, d2);
    if (Math.abs(denominator) < EPSILON) {
      return null;
    }
    t1 += cross(delta, d2) / denominator;
    t2 += cross(delta, d1) / denominator;
  }
  const point = cubicPoint(curve1, t1);
  return inUnitRange(t1) &&
    inUnitRange(t2) &&
    distance(point, cubicPoint(curve2, t2)) < 0.01
    ? { t1, t2, point }
    : null;
}

function splitPiece(piece, t) {
  if (piece.length === 2) {
    const point = lerp(piece[0], piece[1], t);
    return [
      [piece[0], point],
      [point, piece[1]],
    ];
  }
  const [a, b, c, d] = piece;
  const ab = lerp(a, b, t);
  const bc = lerp(b, c, t);
  const cd = lerp(c, d, t);
  const abc = lerp(ab, bc, t);
  const bcd = lerp(bc, cd, t);
  const middle = lerp(abc, bcd, t);
  return [
    [a, ab, abc, middle],
    [middle, bcd, cd, d],
  ];
}

function toCubic(piece) {
  return piece.length === 4
    ? piece
    : [
        piece[0],
        lerp(piece[0], piece[1], 1 / 3),
        lerp(piece[0], piece[1], 2 / 3),
        piece[1],
      ];
}

// -------------------------------------------------------------- caps, joins

/** The points between the end of the left side and the start of the right */
function makeCap(point, direction, halfWeight, cap) {
  const side = scale(leftNormal(direction), halfWeight);
  const forward = scale(direction, halfWeight);
  if (cap === "square") {
    return [add(point, add(side, forward)), add(point, sub(forward, side))];
  } else if (cap === "round") {
    const opposite = scale(side, -1);
    return [
      ...arcPoints(point, side, forward, direction, false),
      add(point, forward),
      ...arcPoints(point, forward, opposite, opposite, false),
    ];
  }
  return [];
}

/**
 * The points strictly between `start` and `end` on the arc around `center`,
 * leaving `start` in the direction of `tangent`. `wide` uses two curves.
 */
function arcPoints(center, start, end, tangent, wide) {
  const radius = Math.hypot(start.x, start.y);
  const direction = normalize(tangent);
  const cosine = clamp(dot(start, end) / (radius * radius), -1, 1);
  const angle = Math.acos(cosine);
  if (wide) {
    const middle = add(
      scale(start, Math.cos(angle / 2)),
      scale(direction, radius * Math.sin(angle / 2))
    );
    const middleTangent = add(
      scale(start, -Math.sin(angle / 2) / radius),
      scale(direction, Math.cos(angle / 2))
    );
    return [
      ...arcPoints(center, start, middle, direction, false),
      add(center, middle),
      ...arcPoints(center, middle, end, middleTangent, false),
    ];
  }
  const handle = (4 / 3) * Math.tan(angle / 4) * radius;
  const endTangent = add(
    scale(start, -Math.sin(angle) / radius),
    scale(direction, Math.cos(angle))
  );
  return [
    { ...add(center, add(start, scale(direction, handle))), type: "cubic" },
    { ...add(center, sub(end, scale(endTangent, handle))), type: "cubic" },
  ];
}

function makeCircle(center, radius) {
  const directions = [
    { x: 1, y: 0 },
    { x: 0, y: 1 },
    { x: -1, y: 0 },
    { x: 0, y: -1 },
  ];
  const points = [];
  directions.forEach((direction, i) => {
    const next = directions[(i + 1) % 4];
    const start = scale(direction, radius);
    points.push(add(center, start));
    points.push(...arcPoints(center, start, scale(next, radius), next, false));
  });
  return {
    points: points.map(({ x, y, type }) => ({
      x: Math.round(x),
      y: Math.round(y),
      ...(type ? { type } : { smooth: true }),
    })),
    isClosed: true,
  };
}

// ---------------------------------------------------------------------- math

const add = (a, b) => ({ x: a.x + b.x, y: a.y + b.y });
const sub = (a, b) => ({ x: a.x - b.x, y: a.y - b.y });
const scale = (a, s) => ({ x: a.x * s, y: a.y * s });
const dot = (a, b) => a.x * b.x + a.y * b.y;
const cross = (a, b) => a.x * b.y - a.y * b.x;
const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const lerp = (a, b, t) => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
const leftNormal = (a) => ({ x: -a.y, y: a.x });
const clamp = (v, min, max) => Math.min(max, Math.max(min, v));
const inUnitRange = (t) => t >= 0 && t <= 1;

function normalize(a) {
  const length = Math.hypot(a.x, a.y);
  return length < EPSILON ? undefined : { x: a.x / length, y: a.y / length };
}

function cubicPoint([a, b, c, d], t) {
  const s = 1 - t;
  const wa = s * s * s;
  const wb = 3 * s * s * t;
  const wc = 3 * s * t * t;
  const wd = t * t * t;
  return {
    x: wa * a.x + wb * b.x + wc * c.x + wd * d.x,
    y: wa * a.y + wb * b.y + wc * c.y + wd * d.y,
  };
}

function cubicDerivative([a, b, c, d], t) {
  const s = 1 - t;
  const wa = 3 * s * s;
  const wb = 6 * s * t;
  const wc = 3 * t * t;
  return {
    x: wa * (b.x - a.x) + wb * (c.x - b.x) + wc * (d.x - c.x),
    y: wa * (b.y - a.y) + wb * (c.y - b.y) + wc * (d.y - c.y),
  };
}

function ringArea(points) {
  // Including the handles is good enough to tell direction and size
  let area = 0;
  for (let i = 0; i < points.length; i++) {
    area += cross(points[i], points[(i + 1) % points.length]);
  }
  return area / 2;
}
