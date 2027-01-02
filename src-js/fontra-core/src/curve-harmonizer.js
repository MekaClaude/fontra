/**
 * curve-harmonizer — set the fullness of curves, and make them flow.
 *
 * All functions take a VarPackedPath and return a new one. They never add, remove
 * or reorder points, except curveStraightLines(), which adds the same handles in
 * every layer. So masters that were compatible stay compatible.
 *
 * The geometry of one cubic segment
 * ---------------------------------
 *
 * The lines through its two handles meet in a corner. The *fullness* of a handle is
 * its length, divided by the distance to that corner. 0.5523 on both sides is a
 * quarter of a circle; more is squarer, less is more pointed. A segment whose handles
 * don't meet in front of it (an S, or a handle of no length) has no fullness. Those
 * are left alone here.
 *
 * Where two curves meet, the eye sees a bump if the curvature jumps, even if the
 * handles are in one line. The curvature at that end of a cubic is
 *
 *     k = 2/3 · d / a²
 *
 * with `a` the length of the near handle, and `d` the distance of the *other* handle's
 * end to the tangent. So k is the same at both sides if a/b = sqrt(d1/d2). That can be
 * reached by changing the handles (the points stay), or by sliding the point between
 * its handles (the handles stay). See also glyphsapp.com/learn/harmonization
 */
import { cubicPoint } from "./ideal-curve.js";
import {
  addVectors,
  distance,
  dotVector,
  mulVectorScalar,
  normalizeVector,
  subVectors,
  vectorLength,
} from "./vector.js";

export const ROUND = (4 / 3) * Math.tan(Math.PI / 8); // 0.5523, a quarter circle
export const TENSION_MIN = 0.3;
export const TENSION_MAX = 1;
export const TENSION_PRESETS = { soft: 0.48, round: ROUND, full: 0.64, square: 0.78 };

const EPSILON = 1e-6;
const MAX_LEG = 20; // a corner that is this many chords away is no corner
const KINK_SIN = Math.sin((6 * Math.PI) / 180);
const STRAIGHTEN_SIN = Math.sin((3 * Math.PI) / 180);
const MAX_JUMP = 9; // a larger jump in curvature is a design decision, not a bump

const cross = (a, b) => a.x * b.y - a.y * b.x;
const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
const isCubicHandle = (point) => point.type === "cubic";

// ------------------------------------------------------------------ segments

/**
 * The cubic segments of a path, as { contourIndex, indices: [p0, h0, h1, p1] }.
 * `pointIndices` limits them to the segments that the selection touches: a selected
 * handle, or both ends. If only single points are selected, the segments next to them.
 */
export function getCurveSegments(path, pointIndices = undefined) {
  const segments = [];
  for (let contourIndex = 0; contourIndex < path.numContours; contourIndex++) {
    for (const indices of iterSegmentIndices(path, contourIndex)) {
      if (
        indices.length === 4 &&
        isCubicHandle(path.getPoint(indices[1])) &&
        isCubicHandle(path.getPoint(indices[2]))
      ) {
        segments.push({ contourIndex, indices });
      }
    }
  }
  return filterBySelection(segments, pointIndices);
}

export function getLineSegments(path, pointIndices = undefined) {
  const segments = [];
  for (let contourIndex = 0; contourIndex < path.numContours; contourIndex++) {
    for (const indices of iterSegmentIndices(path, contourIndex)) {
      if (
        indices.length === 2 &&
        distance(path.getPoint(indices[0]), path.getPoint(indices[1])) > EPSILON
      ) {
        segments.push({ contourIndex, indices });
      }
    }
  }
  return filterBySelection(segments, pointIndices);
}

function filterBySelection(segments, pointIndices) {
  if (!pointIndices?.length) {
    return segments;
  }
  const selected = new Set(pointIndices);
  const whole = segments.filter(
    ({ indices }) =>
      (selected.has(indices[0]) && selected.has(indices.at(-1))) ||
      indices.slice(1, -1).some((i) => selected.has(i))
  );
  return whole.length
    ? whole
    : segments.filter(
        ({ indices }) => selected.has(indices[0]) || selected.has(indices.at(-1))
      );
}

/** Lists of absolute point indices: an on-curve point, its handles, the next one */
function* iterSegmentIndices(path, contourIndex) {
  const start = path.getAbsolutePointIndex(contourIndex, 0);
  const numPoints = path.getNumPointsOfContour(contourIndex);
  const isClosed = path.contourInfo[contourIndex].isClosed;
  const onCurves = [];
  for (let i = 0; i < numPoints; i++) {
    if (!path.getPoint(start + i).type) {
      onCurves.push(i);
    }
  }
  const last = isClosed ? onCurves.length : onCurves.length - 1;
  if (numPoints < 2) {
    return;
  }
  for (let i = 0; i < last; i++) {
    const from = onCurves[i];
    const to = onCurves[i + 1] ?? onCurves[0] + numPoints;
    const indices = [];
    for (let j = from; j <= to; j++) {
      indices.push(start + (j % numPoints));
    }
    yield indices;
  }
}

/** Corner, legs and fullness of four points, or undefined for an S or a near line */
export function getSegmentShape([p0, h0, h1, p1]) {
  const u = subVectors(h0, p0);
  const v = subVectors(h1, p1);
  const a = vectorLength(u);
  const b = vectorLength(v);
  const chord = subVectors(p1, p0);
  const chordLength = vectorLength(chord);
  if (chordLength < EPSILON || (a < EPSILON && b < EPSILON)) {
    return undefined;
  }
  // A handle of no length points to the end of the other one
  const uDir = normalizeVector(a < EPSILON ? subVectors(h1, p0) : u);
  const vDir = normalizeVector(b < EPSILON ? subVectors(h0, p1) : v);
  const det = cross(uDir, vDir);
  if (Math.abs(det) < 0.02) {
    return undefined;
  }
  const legA = cross(chord, vDir) / det;
  const legB = cross(chord, uDir) / det;
  const limit = MAX_LEG * chordLength;
  if (legA <= EPSILON || legB <= EPSILON || legA > limit || legB > limit) {
    return undefined;
  }
  return {
    uDir,
    vDir,
    legA,
    legB,
    fullnessA: a / legA,
    fullnessB: b / legB,
    turn: Math.sign(cross(uDir, mulVectorScalar(vDir, -1))),
    sweep: Math.acos(clamp(-dotVector(uDir, vDir), -1, 1)),
  };
}

/** The fullness that makes a circle arc of this sweep: 0.5523 for 90 degrees */
const roundFullness = (sweep) =>
  sweep < 0.01 ? 2 / 3 : ((4 / 3) * Math.tan(sweep / 4)) / Math.tan(sweep / 2);

/**
 * People think in quarter curves. A curve with more points has shorter segments, for
 * which "round" is another number. Translate, so that one setting fits them all.
 */
function toSegment(tension, sweep) {
  const round = sweep < Math.PI - 0.01 ? roundFullness(sweep) : ROUND;
  return tension <= ROUND
    ? (tension / ROUND) * round
    : round + ((tension - ROUND) / (1 - ROUND)) * (1 - round);
}

function fromSegment(fullness, sweep) {
  const round = sweep < Math.PI - 0.01 ? roundFullness(sweep) : ROUND;
  return fullness <= round
    ? (fullness / round) * ROUND
    : ROUND + ((fullness - round) / (1 - round)) * (1 - ROUND);
}

/** The one fullness for both handles that keeps the area under the curve */
function balancedFullness(a, b) {
  return 2 - Math.sqrt(Math.max(0, 4 - (2 * a + 2 * b - a * b)));
}

// ------------------------------------------------------------------- fullness

const getPoints = (path, indices) => indices.map((i) => path.getPoint(i));

/** The average fullness of the curves, as the slider shows it, or undefined */
export function measureTension(path, segments = getCurveSegments(path)) {
  let sum = 0;
  let count = 0;
  for (const { indices } of segments) {
    const shape = getSegmentShape(getPoints(path, indices));
    if (shape) {
      const fullness = balancedFullness(shape.fullnessA, shape.fullnessB);
      sum += fromSegment(fullness, shape.sweep);
      count++;
    }
  }
  return count ? sum / count : undefined;
}

/**
 * Give all segments the same fullness. With `optical`, curves at the inside of a
 * stroke get a bit more, the thicker the stroke the more. That is what makes the
 * inside look like the outside, and it is what type designers do by hand.
 */
export function setTension(path, segments, tension, { optical = false } = {}) {
  const newPath = path.copy();
  const thickness = optical ? getInnerThickness(path, segments) : undefined;
  segments.forEach(({ indices }, i) => {
    const points = getPoints(path, indices);
    const shape = getSegmentShape(points);
    if (!shape) {
      return;
    }
    const extra = thickness?.[i] ?? 0;
    const fullness = clamp(toSegment(tension, shape.sweep) + extra, 0.05, 1);
    setHandles(newPath, indices, points, shape, fullness, fullness);
  });
  return newPath;
}

function setHandles(path, indices, points, shape, fullnessA, fullnessB) {
  const h0 = addVectors(points[0], mulVectorScalar(shape.uDir, shape.legA * fullnessA));
  const h1 = addVectors(points[3], mulVectorScalar(shape.vDir, shape.legB * fullnessB));
  path.setPointPosition(indices[1], Math.round(h0.x), Math.round(h0.y));
  path.setPointPosition(indices[2], Math.round(h1.x), Math.round(h1.y));
}

/** Per segment: how much fuller it should be, 0 for the outside of a stroke */
function getInnerThickness(path, segments) {
  const outside = getOutsideTurn(path);
  const all = getCurveSegments(path).map(({ indices }) => {
    const points = getPoints(path, indices);
    return { middle: cubicPoint(...points, 0.5), shape: getSegmentShape(points) };
  });
  return segments.map(({ indices }) => {
    const points = getPoints(path, indices);
    const shape = getSegmentShape(points);
    if (!shape || shape.turn === outside) {
      return 0;
    }
    const middle = cubicPoint(...points, 0.5);
    const corner = subVectors(
      addVectors(points[0], mulVectorScalar(shape.uDir, shape.legA)),
      middle
    );
    // The outside curve is between this curve and its corner, or behind that
    const thickness = Math.min(
      ...all
        .filter(
          (other) =>
            other.shape?.turn === outside &&
            dotVector(subVectors(other.middle, middle), corner) > 0
        )
        .map((other) => distance(other.middle, middle))
    );
    const size = (shape.legA + shape.legB) / 2;
    return Number.isFinite(thickness) && thickness < 2 * size
      ? clamp((0.11 * thickness) / (size + thickness), 0, 0.08)
      : 0;
  });
}

/** 1 if outlines go around the black counterclockwise, as usual; -1 if clockwise */
export function getOutsideTurn(path) {
  let largest = 0;
  for (let i = 0; i < path.numContours; i++) {
    const area = polygonArea(path.getUnpackedContour(i).points);
    if (Math.abs(area) > Math.abs(largest)) {
      largest = area;
    }
  }
  return largest < 0 ? -1 : 1;
}

export function polygonArea(points) {
  let area = 0;
  points.forEach((point, i) => (area += cross(point, points[(i + 1) % points.length])));
  return area / 2;
}

// ------------------------------------------------------------- joins and flow

/** The smooth points between two of these segments, with all points that matter */
function getJoins(path, segments) {
  const byStart = new Map(segments.map(({ indices }) => [indices[0], indices]));
  const joins = [];
  for (const { indices } of segments) {
    const next = byStart.get(indices[3]);
    if (next && path.getPoint(indices[3]).smooth) {
      joins.push({
        node: indices[3],
        farIn: indices[1],
        nearIn: indices[2],
        nearOut: next[1],
        farOut: next[2],
      });
    }
  }
  return joins;
}

/** Curvatures (times 3/2) before and after the join, signed; undefined at a kink */
function getJoinCurvatures(get, join) {
  const node = get(join.node);
  const into = subVectors(node, get(join.nearIn));
  const out = subVectors(get(join.nearOut), node);
  const a = vectorLength(into);
  const b = vectorLength(out);
  if (a < EPSILON || b < EPSILON) {
    return undefined;
  }
  const sine = cross(into, out) / (a * b);
  if (Math.abs(sine) > KINK_SIN || dotVector(into, out) < 0) {
    return undefined;
  }
  const tangent = normalizeVector(
    addVectors(normalizeVector(into), normalizeVector(out))
  );
  const d1 = cross(tangent, subVectors(get(join.farIn), node));
  const d2 = cross(tangent, subVectors(get(join.farOut), node));
  return { a, b, d1, d2, k1: d1 / a ** 2, k2: d2 / b ** 2, sine, tangent };
}

/**
 * How well the curves flow into each other: 1 is perfect, undefined if there is no
 * smooth point between two curves. A kink counts as 0.
 */
export function measureFlow(path, segments = getCurveSegments(path)) {
  const joins = getJoins(path, segments);
  if (!joins.length) {
    return undefined;
  }
  const get = (i) => path.getPoint(i);
  const scores = joins.map((join) => scoreJoin(getJoinCurvatures(get, join)));
  return scores.reduce((sum, score) => sum + score, 0) / scores.length;
}

function scoreJoin(curvatures) {
  if (!curvatures) {
    return 0;
  }
  const { k1, k2, sine } = curvatures;
  const largest = Math.max(Math.abs(k1), Math.abs(k2));
  const jump = largest < 1e-9 ? 0 : Math.min(1, Math.abs(k1 - k2) / largest);
  return (1 - jump) * (1 - Math.min(1, Math.abs(sine) / KINK_SIN) * 0.5);
}

/**
 * Make curves flow: even out the two handles of each segment, and take away the
 * jumps in curvature at the smooth points between them.
 *
 *   strength   0 to 1, how far to go from the old shape to the new one
 *   keepPoints true: only handles change. false: a smooth point may also slide along
 *              its tangent. Extremes keep their height and width either way.
 */
export function harmonize(path, segments, { strength = 1, keepPoints = true } = {}) {
  const joins = getJoins(path, segments);
  const points = new Map();
  for (const { indices } of segments) {
    for (const i of indices) {
      const { x, y } = path.getPoint(i);
      points.set(i, { x, y });
    }
  }
  const get = (i) => points.get(i);

  const fixed = new Set(); // joins that are not a bump
  for (const join of joins) {
    const curvatures = getJoinCurvatures(get, join);
    if (!curvatures) {
      fixed.add(join);
      continue;
    }
    const { d1, d2 } = curvatures;
    const ratio = Math.abs(d1) / Math.max(EPSILON, Math.abs(d2));
    if (d1 * d2 <= 0 || ratio > MAX_JUMP || ratio < 1 / MAX_JUMP) {
      fixed.add(join); // the curve turns the other way here
    }
    alignHandles(points, join);
  }
  const active = joins.filter((join) => !fixed.has(join));
  repairSegments(path, points, segments);

  for (let round = 0; round < 24; round++) {
    for (const { indices } of segments) {
      balanceSegment(points, indices, 0.5 * (1 - round / 24));
    }
    for (const join of active) {
      smoothJoin(points, join, keepPoints, 0.7);
    }
  }
  for (let round = 0; round < 40; round++) {
    for (const join of active) {
      smoothJoin(points, join, keepPoints, 1);
    }
  }

  const newPath = path.copy();
  for (const [i, { x, y }] of points) {
    const old = path.getPoint(i);
    points.set(i, {
      x: Math.round(old.x + (x - old.x) * strength),
      y: Math.round(old.y + (y - old.y) * strength),
    });
  }
  if (strength >= 1) {
    polishRounding(points, active);
  }
  for (const [i, { x, y }] of points) {
    newPath.setPointPosition(i, x, y);
  }
  return newPath;
}

/**
 * A handle that was pulled much too far is a mistake, and not something to even out:
 * give such a curve the tension that the other curves of its contour have.
 */
function repairSegments(path, points, segments) {
  const getFault = ({ fullnessA, fullnessB }) => {
    const [low, high] = [fullnessA, fullnessB].sort((a, b) => a - b);
    const unevenness = high / Math.max(EPSILON, low);
    return clamp(Math.max((high - 0.95) / 0.1, (unevenness - 1.8) / 0.6), 0, 1);
  };
  const examples = new Map(); // by contour, the tensions of its good curves
  for (const { contourIndex, indices } of getCurveSegments(path)) {
    const shape = getSegmentShape(getPoints(path, indices));
    if (shape && !getFault(shape)) {
      const fullness = balancedFullness(shape.fullnessA, shape.fullnessB);
      examples.set(contourIndex, [
        ...(examples.get(contourIndex) ?? []),
        fromSegment(fullness, shape.sweep),
      ]);
    }
  }
  for (const { contourIndex, indices } of segments) {
    const tensions = examples.get(contourIndex)?.sort((a, b) => a - b);
    const shape = getSegmentShape(indices.map((i) => points.get(i)));
    const fault = shape && getFault(shape);
    if (!fault || !tensions) {
      continue;
    }
    const typical = toSegment(tensions[tensions.length >> 1], shape.sweep);
    const { fullnessA, fullnessB, uDir, vDir, legA, legB } = shape;
    const a = (fullnessA + (typical - fullnessA) * fault) * legA;
    const b = (fullnessB + (typical - fullnessB) * fault) * legB;
    points.set(
      indices[1],
      addVectors(points.get(indices[0]), mulVectorScalar(uDir, a))
    );
    points.set(
      indices[2],
      addVectors(points.get(indices[3]), mulVectorScalar(vDir, b))
    );
  }
}

/** Put both handles on one line; on a pure horizontal or vertical if nearly so */
function alignHandles(points, { node, nearIn, nearOut }) {
  const center = points.get(node);
  const a = distance(points.get(nearIn), center);
  const b = distance(points.get(nearOut), center);
  let direction = normalizeVector(subVectors(points.get(nearOut), points.get(nearIn)));
  if (Math.abs(direction.x) < STRAIGHTEN_SIN) {
    direction = { x: 0, y: Math.sign(direction.y) };
  } else if (Math.abs(direction.y) < STRAIGHTEN_SIN) {
    direction = { x: Math.sign(direction.x), y: 0 };
  }
  points.set(nearIn, subVectors(center, mulVectorScalar(direction, a)));
  points.set(nearOut, addVectors(center, mulVectorScalar(direction, b)));
}

function balanceSegment(points, indices, amount) {
  const segment = indices.map((i) => points.get(i));
  const shape = getSegmentShape(segment);
  if (!shape) {
    return;
  }
  const { fullnessA, fullnessB, uDir, vDir, legA, legB } = shape;
  const target = balancedFullness(fullnessA, fullnessB);
  if (!(target > 0.02 && target <= 1)) {
    return;
  }
  const a = (fullnessA + (target - fullnessA) * amount) * legA;
  const b = (fullnessB + (target - fullnessB) * amount) * legB;
  points.set(indices[1], addVectors(segment[0], mulVectorScalar(uDir, a)));
  points.set(indices[2], addVectors(segment[3], mulVectorScalar(vDir, b)));
}

function smoothJoin(points, join, keepPoints, amount) {
  const curvatures = getJoinCurvatures((i) => points.get(i), join);
  if (!curvatures || curvatures.d1 * curvatures.d2 <= 0) {
    return;
  }
  const { a, b, d1, d2, tangent } = curvatures;
  const ratio = clamp(Math.sqrt(d1 / d2), 1 / 3, 3);
  const node = points.get(join.node);
  if (keepPoints) {
    const middle = Math.sqrt(a * b);
    const newA = a + (middle * Math.sqrt(ratio) - a) * amount;
    const newB = b + (middle / Math.sqrt(ratio) - b) * amount;
    points.set(join.nearIn, subVectors(node, mulVectorScalar(tangent, newA)));
    points.set(join.nearOut, addVectors(node, mulVectorScalar(tangent, newB)));
  } else {
    const shift = (((a + b) * ratio) / (1 + ratio) - a) * amount;
    points.set(join.node, addVectors(node, mulVectorScalar(tangent, shift)));
  }
}

/** Whole units bring small jumps back. Try the neighboring ones, along the tangent. */
function polishRounding(points, joins) {
  const get = (i) => points.get(i);
  // A handle matters to the joins at both ends of its curve, and to no others
  const joinsByHandle = new Map();
  for (const join of joins) {
    for (const i of [join.farIn, join.nearIn, join.nearOut, join.farOut]) {
      joinsByHandle.set(i, [...(joinsByHandle.get(i) ?? []), join]);
    }
  }
  const getScore = (handle) =>
    joinsByHandle
      .get(handle)
      .reduce((sum, join) => sum + scoreJoin(getJoinCurvatures(get, join)), 0);
  for (let round = 0; round < 2; round++) {
    for (const { node, nearIn, nearOut } of joins) {
      for (const handle of [nearIn, nearOut]) {
        const old = get(handle);
        const center = get(node);
        const isHorizontal = old.y === center.y;
        if (!isHorizontal && old.x !== center.x) {
          continue; // any other direction would bend the join
        }
        let best = { score: getScore(handle), point: old };
        for (const step of [-1, 1]) {
          const point = isHorizontal
            ? { x: old.x + step, y: old.y }
            : { x: old.x, y: old.y + step };
          points.set(handle, point);
          const score = getScore(handle);
          if (score > best.score + 1e-6) {
            best = { score, point };
          }
        }
        points.set(handle, best.point);
      }
    }
  }
}

// -------------------------------------------------------------- straight lines

/**
 * Turn lines into curves that go through the same points. `segments` come from
 * getLineSegments() of the first path; every path gets the same new handles.
 * A diamond becomes an ellipse, and a rectangle a circle around it.
 */
export function curveStraightLines(paths, segments, tension = ROUND) {
  const byContour = new Map();
  for (const { contourIndex, indices } of segments) {
    if (!byContour.has(contourIndex)) {
      byContour.set(contourIndex, new Set());
    }
    byContour.get(contourIndex).add(indices[0]);
  }
  return paths.map((path) => {
    const newPath = path.copy();
    for (const [contourIndex, starts] of byContour) {
      if (contourIndex < path.numContours) {
        const firstIndex = path.getAbsolutePointIndex(contourIndex, 0);
        const isCurved = new Set([...starts].map((index) => index - firstIndex));
        const contour = path.getUnpackedContour(contourIndex);
        contour.points = curveContour(contour, isCurved, tension);
        newPath.deleteContour(contourIndex);
        newPath.insertUnpackedContour(contourIndex, contour);
      }
    }
    return newPath;
  });
}

function curveContour({ points, isClosed }, isCurved, tension) {
  const count = points.length;
  const at = (i) => (isClosed ? points[(i + count) % count] : points[i]);
  const isCurvedAt = (i) => isCurved.has((i + count) % count) && at(i) && at(i + 1);

  // The direction in which the outline goes through a point
  const tangentAt = (i) => {
    const point = at(i);
    const previous = at(i - 1);
    const next = at(i + 1);
    if (isCurvedAt(i - 1) && isCurvedAt(i)) {
      return straighten(tangentTo(previous, next));
    }
    // One side stays as it is: go on in its direction. An open end has no such side.
    const followsNext = isCurvedAt(i - 1) ? !!next : !previous;
    return followsNext ? tangentTo(point, next) : tangentTo(previous, point);
  };

  const result = [];
  points.forEach((point, i) => {
    const isJoin = (isCurvedAt(i - 1) || isCurvedAt(i)) && at(i - 1) && at(i + 1);
    result.push(isJoin ? { ...point, smooth: true } : { ...point });
    if (!isCurvedAt(i)) {
      return;
    }
    const end = at(i + 1);
    const startTangent = tangentAt(i);
    const endTangent = tangentAt((i + 1) % count);
    const chord = distance(point, end);
    let a = chord / 3;
    let b = a;
    const shape = getSegmentShape([
      point,
      addVectors(point, mulVectorScalar(startTangent, a)),
      subVectors(end, mulVectorScalar(endTangent, b)),
      end,
    ]);
    if (shape) {
      const fullness = toSegment(tension, shape.sweep);
      // Keep the handles sensible if the corner is far away
      a = Math.min(shape.legA * fullness, chord);
      b = Math.min(shape.legB * fullness, chord);
    } else if (dotVector(startTangent, endTangent) < 0) {
      a = b = ((2 / 3) * chord * tension) / ROUND; // a half circle
    }
    for (const { x, y } of [
      addVectors(point, mulVectorScalar(startTangent, a)),
      subVectors(end, mulVectorScalar(endTangent, b)),
    ]) {
      result.push({ x: Math.round(x), y: Math.round(y), type: "cubic" });
    }
  });
  return result;
}

function tangentTo(from, to) {
  const vector = subVectors(to, from);
  return vectorLength(vector) < EPSILON ? { x: 1, y: 0 } : normalizeVector(vector);
}

function straighten(direction) {
  const limit = Math.sin((10 * Math.PI) / 180);
  if (Math.abs(direction.x) < limit) {
    return { x: 0, y: Math.sign(direction.y) };
  }
  if (Math.abs(direction.y) < limit) {
    return { x: Math.sign(direction.x), y: 0 };
  }
  return direction;
}
