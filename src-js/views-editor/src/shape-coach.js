// Shape Coach: finds what a beginner would want to know about an outline.
// Straight lines that do or don't reach the baseline, x-height and so on,
// curves without overshoot, and handles that make a curve bumpy.
//
// This is the analysis and the fixes, free of DOM and editor state. The canvas
// marks are in shape-coach-layer.js, the tips in shape-coach-tutorials.js.

import { findMissingExtremes } from "@fontra/core/outline-checks.js";
import { insertPoint } from "@fontra/core/path-functions.js";
import { VarPackedPath } from "@fontra/core/var-path.js";
import { getMetricLines } from "./snap-engine.js";
import { computeApex, isDegenerate } from "./triangle-guardian-geometry.js";
import { translateText } from "@fontra/core/translate-text.js";

// "good" is a confirmation, "hint" may be on purpose, "fix" is almost
// certainly a mistake.
export const LEVELS = ["fix", "hint", "good"];

// Sizes are for 1000 units per em, and scaled for other fonts.
const NEAR_LINE = 20; // closer than this was probably meant to be on the line
const MIN_LINE_LENGTH = 20;
const MIN_OVERSHOOT = 4;
const MAX_OVERSHOOT = 30;
const FAR_OVERSHOOT = 50;
const DEFAULT_OVERSHOOT = 12;

const STRAIGHT_HANDLE_DEGREES = 5;
const MIN_HANDLE_LENGTH = 10;
const KINK_MAX_DEGREES = 12;
const KINK_HINT_DEGREES = 6;
const APEX_TOLERANCE = 0.75; // the same as Triangle Guardian
const UNEVEN_RATIO = 2.2;
const SHORT_HANDLES = 0.35;
const GOOD_TENSION = 0.55; // close to a circle

const degrees = (radians) => (radians * 180) / Math.PI;
const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

/**
 * All findings for a path, the most important first. Each one has:
 *   kind      which tip belongs to it
 *   level     "fix", "hint" or "good"
 *   x, y      where to mark it
 *   points    the indices of the points it is about
 *   key       the same for the same problem after an unrelated edit
 * and, depending on the kind, `metric`, `offset` and `line`.
 */
export function analyzeShape(path, { lineMetrics, unitsPerEm = 1000 } = {}) {
  if (!path?.numContours) {
    return [];
  }
  const context = {
    path,
    scale: unitsPerEm / 1000,
    metrics: getMetricLines(lineMetrics),
    contours: getContours(path),
    findings: [],
  };
  checkLines(context);
  checkRounds(context);
  checkKinks(context);
  checkHandles(context);
  checkExtremes(context);

  for (const finding of context.findings) {
    finding.key = `${finding.kind}/${finding.points.join(",")}`;
  }
  return context.findings.sort(
    (a, b) => LEVELS.indexOf(a.level) - LEVELS.indexOf(b.level)
  );
}

// The contours as segments and the joints between them. Segments that share
// implied on-curve points (TrueType curves) are left out of the joints.
function getContours(path) {
  const contours = [];
  for (let contourIndex = 0; contourIndex < path.numContours; contourIndex++) {
    const segments = [];
    for (const segment of path.iterContourDecomposedSegments(contourIndex)) {
      const { type, points, parentPointIndices } = segment;
      segments.push({
        type,
        points,
        indices: parentPointIndices,
        isPlain: parentPointIndices.length === points.length,
      });
    }
    const joints = [];
    const { isClosed } = path.contourInfo[contourIndex];
    segments.forEach((next, i) => {
      const previous = i ? segments[i - 1] : isClosed ? segments.at(-1) : null;
      if (next.isPlain && (!previous || previous.isPlain)) {
        joints.push({ index: next.indices[0], point: next.points[0], previous, next });
      }
    });
    const last = segments.at(-1);
    if (!isClosed && last?.isPlain) {
      joints.push({
        index: last.indices.at(-1),
        point: last.points.at(-1),
        previous: last,
        next: null,
      });
    }
    contours.push({ contourIndex, segments, joints, isClosed });
  }
  return contours;
}

function nearestMetric(metrics, y) {
  let best = null;
  for (const metric of metrics) {
    const offset = y - metric.value;
    if (!best || Math.abs(offset) < Math.abs(best.offset)) {
      best = { metric, offset };
    }
  }
  return best;
}

// --- Straight lines ---------------------------------------------------------

function checkLines({ contours, metrics, scale, findings }) {
  const near = NEAR_LINE * scale;
  const nearMetrics = getMetricsToReach(contours, metrics, scale);
  const offLine = [];
  const onLine = [];
  const levelPoints = new Set(); // ends of the lines that are (nearly) level

  for (const { segments, isClosed } of contours) {
    for (const [i, { type, points, indices }] of segments.entries()) {
      if (type !== "line") {
        continue;
      }
      const [a, b] = points;
      const dx = Math.abs(b.x - a.x);
      const dy = Math.abs(b.y - a.y);
      const middle = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
      const line = [a, b];
      const isLong = Math.max(dx, dy) >= MIN_LINE_LENGTH * scale;

      if (dy === 0 && dx > 0) {
        indices.forEach((index) => levelPoints.add(index));
        const isOnLine = metrics.some(({ value }) => value === a.y);
        const { metric, offset } = nearestMetric(isOnLine ? metrics : nearMetrics, a.y);
        if (offset === 0) {
          onLine.push({ metric, line });
          findings.push({
            kind: "line-on-line",
            level: "good",
            ...middle,
            points: indices,
            line,
            metric,
            offset,
          });
        } else if (
          Math.abs(offset) <= FAR_OVERSHOOT * scale &&
          offset < 0 === isBottomLine(metric) &&
          isCurve(segments[i - 1] ?? (isClosed && segments.at(-1))) &&
          isCurve(segments[i + 1] ?? (isClosed && segments[0]))
        ) {
          // The flat middle of a wide, round top or bottom
          findings.push({
            kind: "round-overshoot",
            level: "good",
            ...middle,
            points: indices,
            metric,
            offset,
          });
        } else if (isLong && Math.abs(offset) <= near) {
          offLine.push({
            kind: "line-off-line",
            level: "fix",
            ...middle,
            points: indices,
            line,
            metric,
            offset,
          });
        }
      } else if (
        isLong &&
        dy > 0 &&
        (dy <= Math.max(2 * scale, dx * 0.02) || isFootOffLine(nearMetrics, line, near))
      ) {
        indices.forEach((index) => levelPoints.add(index));
        const { metric, offset } = nearestMetric(nearMetrics, middle.y);
        const isNear = Math.abs(offset) <= near;
        findings.push({
          kind: "line-tilted",
          level: "fix",
          ...middle,
          points: indices,
          line,
          direction: "horizontal",
          tilt: dy,
          metric: isNear ? metric : undefined,
          // One end may touch the line while the other does not
          touches: isNear && points.some(({ y }) => y === metric.value),
        });
      } else if (isLong && dx > 0 && dx <= Math.max(2 * scale, dy * 0.012)) {
        findings.push({
          kind: "line-tilted",
          level: "hint", // a stem can be tapered on purpose
          ...middle,
          points: indices,
          line,
          direction: "vertical",
          tilt: dx,
        });
      }
    }
  }

  // A line close above the baseline is not a mistake when it is the top of a
  // thin serif that itself stands on the baseline.
  for (const finding of offLine) {
    const [from, to] = [finding.line[0].x, finding.line[1].x].sort((a, b) => a - b);
    const isThinStroke = onLine.some(
      ({ metric, line }) =>
        metric === finding.metric &&
        Math.min(line[0].x, line[1].x) < to &&
        Math.max(line[0].x, line[1].x) > from
    );
    if (!isThinStroke) {
      findings.push(finding);
    }
  }

  // The tips of lines that are not level: the foot of a stem that is still a
  // single line, or the point of a V.
  for (const { joints } of contours) {
    for (const { index, point, previous, next } of joints) {
      const neighbors = [];
      if (previous) {
        neighbors.push(previous.points[0]);
      }
      if (next) {
        neighbors.push(next.points.at(-1));
      }
      const hasLine = previous?.type === "line" || next?.type === "line";
      const hasCurve = [previous, next].some((s) => s && s.type !== "line");
      if (!hasLine || hasCurve || levelPoints.has(index)) {
        continue;
      }
      const isLowest = neighbors.every(({ y }) => y > point.y);
      const isHighest = neighbors.every(({ y }) => y < point.y);
      if (!isLowest && !isHighest) {
        continue;
      }
      const { metric, offset } = nearestMetric(
        metrics.filter((metric) => isLowest === isBottomLine(metric)),
        point.y
      ) || { offset: Infinity };
      const isOpenEnd = neighbors.length === 1;
      if (offset === 0) {
        findings.push({
          kind: "line-on-line",
          level: "good",
          x: point.x,
          y: point.y,
          points: [index],
          metric,
          offset,
        });
      } else if (Math.abs(offset) <= near) {
        // A sharp point may stick out a little, like a round shape does.
        const isOutside = isLowest ? offset < 0 : offset > 0;
        if (isOpenEnd || !isOutside) {
          findings.push({
            kind: "line-off-line",
            level: "fix",
            x: point.x,
            y: point.y,
            points: [index],
            metric,
            offset,
          });
        }
      }
    }
  }
}

// The lines a flat edge is meant to reach. The bar of an E may well end up near
// the x-height, but that is no mistake: a taller letter does not use that line.
function getMetricsToReach(contours, metrics, scale) {
  const xHeight = metrics.find(({ name }) => name === "xHeight");
  const isTall =
    xHeight &&
    contours.some(({ segments }) =>
      segments.some(({ points }) => points[0].y > xHeight.value + FAR_OVERSHOOT * scale)
    );
  return isTall ? metrics.filter((metric) => metric !== xHeight) : metrics;
}

// A short, nearly level edge with both ends close to the same line: the foot of
// a stem with one corner out of place.
function isFootOffLine(metrics, [a, b], near) {
  const { metric } = nearestMetric(metrics, (a.y + b.y) / 2);
  return (
    Math.abs(b.y - a.y) <= Math.abs(b.x - a.x) * 0.12 &&
    [a, b].every(({ y }) => Math.abs(y - metric.value) <= near)
  );
}

function isBottomLine({ name, value }) {
  return name === "baseline" || name === "descender" || value < 0;
}

// --- Round shapes and overshoot ---------------------------------------------

function checkRounds({ contours, metrics, scale, findings }) {
  const candidates = [];
  for (const { joints } of contours) {
    for (const { index, point, previous, next } of joints) {
      if (!isCurve(previous) || !isCurve(next)) {
        continue;
      }
      const handles = [previous.points.at(-2), next.points[1]];
      if (handles.some((handle) => Math.abs(handle.y - point.y) > 2 * scale)) {
        continue;
      }
      // The points further away decide whether this is a top or a bottom
      const others = [previous.points[0], next.points.at(-1)];
      const isBottom = others.every(({ y }) => y > point.y);
      const isTop = others.every(({ y }) => y < point.y);
      if (!isBottom && !isTop) {
        continue;
      }
      let best = null;
      for (const metric of metrics) {
        if (isBottomLine(metric) !== isBottom) {
          continue;
        }
        const outside = isBottom ? metric.value - point.y : point.y - metric.value;
        if (!best || Math.abs(outside) < Math.abs(best.outside)) {
          best = { metric, outside };
        }
      }
      if (
        best &&
        best.outside >= -NEAR_LINE * scale &&
        best.outside <= FAR_OVERSHOOT * scale
      ) {
        candidates.push({ index, point, isBottom, ...best });
      }
    }
  }

  for (const { index, point, isBottom, metric, outside } of candidates) {
    const size = outside / scale;
    let kind, level;
    if (size < 0) {
      // The inside of a thin O is close to the line too: only the outermost
      // curve counts.
      const isInside = candidates.some(
        (other) =>
          other.metric === metric &&
          other.outside >= 0 &&
          Math.abs(other.point.x - point.x) < 100 * scale
      );
      if (isInside) {
        continue;
      }
      [kind, level] = ["round-short", "fix"];
    } else if (size < MIN_OVERSHOOT) {
      [kind, level] = ["round-flat", "hint"];
    } else if (size <= MAX_OVERSHOOT) {
      [kind, level] = ["round-overshoot", "good"];
    } else {
      [kind, level] = ["round-far", "hint"];
    }
    const overshoot = Math.abs(metric.zone) || Math.round(DEFAULT_OVERSHOOT * scale);
    findings.push({
      kind,
      level,
      x: point.x,
      y: point.y,
      points: [index],
      metric,
      offset: point.y - metric.value,
      targetY: metric.value + (isBottom ? -overshoot : overshoot),
    });
  }
}

function isCurve(segment) {
  return segment?.type === "cubic" || segment?.type === "quad";
}

// --- Joints that are almost smooth ------------------------------------------

function checkKinks({ contours, path, findings }) {
  for (const { joints } of contours) {
    for (const { index, point, previous, next } of joints) {
      if (!previous || !next || (!isCurve(previous) && !isCurve(next))) {
        continue;
      }
      const before = previous.points.at(-2);
      const after = next.points[1];
      const lengthBefore = distance(before, point);
      const lengthAfter = distance(after, point);
      if (lengthBefore < 5 || lengthAfter < 5) {
        continue;
      }
      const cross =
        (point.x - before.x) * (after.y - point.y) -
        (point.y - before.y) * (after.x - point.x);
      const dot =
        (point.x - before.x) * (after.x - point.x) +
        (point.y - before.y) * (after.y - point.y);
      const angle = Math.abs(degrees(Math.atan2(cross, dot)));
      if (angle > KINK_MAX_DEGREES) {
        continue;
      }
      // Points are on whole units: a perfect joint can be off by a fraction.
      const deviation = Math.abs(cross) / Math.max(lengthBefore, lengthAfter);
      if (deviation <= 1) {
        continue;
      }
      const isSmooth = !!(path.pointTypes[index] & VarPackedPath.SMOOTH_FLAG);
      findings.push({
        kind: "kink",
        level: isSmooth || angle <= KINK_HINT_DEGREES ? "fix" : "hint",
        x: point.x,
        y: point.y,
        points: [index],
        angle,
        neighbors: [previous.indices.at(-2), next.indices[1]],
        isLine: [previous.type === "line", next.type === "line"],
      });
    }
  }
}

// --- Handles ----------------------------------------------------------------

function checkHandles({ contours, scale, findings }) {
  const kinkedHandles = new Set(
    findings.filter(({ kind }) => kind === "kink").flatMap(({ neighbors }) => neighbors)
  );

  for (const { joints } of contours) {
    for (const { index, point, previous, next } of joints) {
      const sides = [
        [previous, previous?.points.at(-2), previous?.indices.at(-2), next],
        [next, next?.points[1], next?.indices[1], previous],
      ];
      for (const [segment, handle, handleIndex, otherSegment] of sides) {
        if (segment?.type !== "cubic" || kinkedHandles.has(handleIndex)) {
          continue;
        }
        const dx = Math.abs(handle.x - point.x);
        const dy = Math.abs(handle.y - point.y);
        const minor = Math.min(dx, dy);
        const major = Math.max(dx, dy);
        const angle = degrees(Math.atan2(minor, major));
        if (!minor || major < MIN_HANDLE_LENGTH || angle > STRAIGHT_HANDLE_DEGREES) {
          continue;
        }
        // A handle that continues a slanted line has to follow that line
        if (otherSegment?.type === "line") {
          const end = otherSegment.points[otherSegment === previous ? 0 : 1];
          const isStraight = end.x === point.x || end.y === point.y;
          if (!isStraight) {
            continue;
          }
        }
        findings.push({
          kind: "handle-tilted",
          level: "fix",
          x: handle.x,
          y: handle.y,
          points: [handleIndex],
          anchor: index,
          angle,
          direction: dx > dy ? "horizontal" : "vertical",
          line: [point, handle],
        });
      }
    }
  }

  for (const { segments } of contours) {
    for (const { type, points, indices, isPlain } of segments) {
      if (type !== "cubic" || !isPlain || isDegenerate(...points)) {
        continue;
      }
      const [P0, P1, P2, P3] = points;
      if (distance(P0, P3) < MIN_LINE_LENGTH * scale) {
        continue;
      }
      const { apex, isSCurve } = computeApex(P0, P1, P2, P3);
      if (!apex || isSCurve) {
        continue;
      }
      const reach = [distance(P0, apex), distance(P3, apex)];
      const lengths = [distance(P0, P1), distance(P3, P2)];
      if (reach.some((value) => value < 1)) {
        continue;
      }
      const tooLong = [0, 1].filter((i) => lengths[i] > reach[i] + APEX_TOLERANCE);
      if (tooLong.length) {
        for (const i of tooLong) {
          const handle = points[i + 1];
          findings.push({
            kind: "handle-long",
            level: "fix",
            x: handle.x,
            y: handle.y,
            points: [indices[i + 1]],
            segment: indices,
            line: [i ? P3 : P0, handle],
          });
        }
        continue;
      }
      const tension = lengths.map((length, i) => length / reach[i]);
      const middle = curveMiddle(points);
      if (Math.max(...tension) < SHORT_HANDLES) {
        findings.push({
          kind: "handles-short",
          level: "hint",
          ...middle,
          points: indices.slice(1, 3),
          segment: indices,
          tension,
        });
      } else if (Math.max(...tension) / Math.min(...tension) > UNEVEN_RATIO) {
        findings.push({
          kind: "handles-uneven",
          level: "hint",
          ...middle,
          points: indices.slice(1, 3),
          segment: indices,
          tension,
        });
      }
    }
  }
}

function curveMiddle([P0, P1, P2, P3]) {
  return {
    x: (P0.x + 3 * P1.x + 3 * P2.x + P3.x) / 8,
    y: (P0.y + 3 * P1.y + 3 * P2.y + P3.y) / 8,
  };
}

// --- Extremes ---------------------------------------------------------------

function checkExtremes({ path, scale, findings, contours }) {
  for (const extreme of findMissingExtremes(path, 1)) {
    const segment = contours[extreme.contourIndex].segments[extreme.segmentIndex];
    // Right next to a point the cause is a tilted handle, not a missing point
    const nearest = Math.min(
      distance(segment.points[0], extreme),
      distance(segment.points.at(-1), extreme)
    );
    const chord = distance(segment.points[0], segment.points.at(-1));
    if (!segment.isPlain || nearest < Math.max(5 * scale, chord * 0.06)) {
      continue;
    }
    findings.push({
      kind: "extreme-missing",
      level: "fix",
      x: extreme.x,
      y: extreme.y,
      points: [segment.indices[0], segment.indices.at(-1)],
      contourIndex: extreme.contourIndex,
      segmentIndex: extreme.segmentIndex,
      t: extreme.t,
    });
  }
}

// ----------------------------------------------------------------------------
// Fixes. They work from the point indices, so the same fix can be applied to
// every source that is being edited.

const pointAt = (path, index) => path.getPoint(index);

function setPoint(path, index, { x, y }) {
  path.setPointPosition(index, Math.round(x), Math.round(y));
}

function isOffCurve(path, index) {
  return (
    (path.pointTypes[index] & VarPackedPath.POINT_TYPE_MASK) !== VarPackedPath.ON_CURVE
  );
}

// Move an on-curve point together with its handles.
function movePoint(path, index, dx, dy) {
  const [contourIndex, contourPointIndex] = path.getContourAndPointIndex(index);
  const numPoints = path.getNumPointsOfContour(contourIndex);
  const { isClosed } = path.contourInfo[contourIndex];
  const start = index - contourPointIndex;
  const moving = new Set([index]);
  for (const direction of [-1, 1]) {
    let neighbor = contourPointIndex + direction;
    if (isClosed) {
      neighbor = (neighbor + numPoints) % numPoints;
    }
    if (neighbor >= 0 && neighbor < numPoints && isOffCurve(path, start + neighbor)) {
      moving.add(start + neighbor);
    }
  }
  for (const i of moving) {
    const { x, y } = pointAt(path, i);
    path.setPointPosition(i, x + dx, y + dy);
  }
}

function setHandleLength(path, anchorIndex, handleIndex, length) {
  const anchor = pointAt(path, anchorIndex);
  const handle = pointAt(path, handleIndex);
  const factor = length / distance(anchor, handle);
  setPoint(path, handleIndex, {
    x: anchor.x + (handle.x - anchor.x) * factor,
    y: anchor.y + (handle.y - anchor.y) * factor,
  });
}

function setTension(path, segment, getTension) {
  const points = segment.map((index) => pointAt(path, index));
  if (isDegenerate(...points)) {
    return;
  }
  const { apex, isSCurve } = computeApex(...points);
  if (!apex || isSCurve) {
    return;
  }
  const [i0, i1, i2, i3] = segment;
  const reach = [distance(points[0], apex), distance(points[3], apex)];
  const tension = getTension([
    distance(points[0], points[1]) / reach[0],
    distance(points[3], points[2]) / reach[1],
  ]);
  setHandleLength(path, i0, i1, reach[0] * tension);
  setHandleLength(path, i3, i2, reach[1] * tension);
}

const fixes = {
  "line-off-line": (path, { points, metric }) => {
    for (const index of points) {
      movePoint(path, index, 0, metric.value - pointAt(path, index).y);
    }
  },

  "line-tilted": (path, { points, metric, direction }) => {
    const [a, b] = points.map((index) => pointAt(path, index));
    const isLevel = direction === "horizontal";
    const y = metric ? metric.value : Math.round((a.y + b.y) / 2);
    const x = Math.round((a.x + b.x) / 2);
    points.forEach((index, i) => {
      const point = i ? b : a;
      movePoint(path, index, isLevel ? 0 : x - point.x, isLevel ? y - point.y : 0);
    });
  },

  "round-short": moveToOvershoot,
  "round-flat": moveToOvershoot,
  "round-far": moveToOvershoot,

  "kink": (path, { points: [index], neighbors, isLine }) => {
    const point = pointAt(path, index);
    const [before, after] = neighbors.map((i) => pointAt(path, i));
    const lengths = [distance(before, point), distance(after, point)];
    // The direction from before to after, as a unit vector
    let direction;
    const lineSide = isLine.indexOf(true);
    if (lineSide >= 0) {
      const end = lineSide ? after : before;
      const sign = lineSide ? 1 : -1;
      direction = {
        x: (sign * (end.x - point.x)) / lengths[lineSide],
        y: (sign * (end.y - point.y)) / lengths[lineSide],
      };
    } else {
      const x = (point.x - before.x) / lengths[0] + (after.x - point.x) / lengths[1];
      const y = (point.y - before.y) / lengths[0] + (after.y - point.y) / lengths[1];
      const length = Math.hypot(x, y);
      direction = { x: x / length, y: y / length };
      const tilt = degrees(
        Math.atan2(
          Math.min(Math.abs(x), Math.abs(y)),
          Math.max(Math.abs(x), Math.abs(y))
        )
      );
      if (tilt <= KINK_MAX_DEGREES) {
        // Almost straight up or sideways: make it exactly so
        direction =
          Math.abs(x) > Math.abs(y)
            ? { x: Math.sign(x), y: 0 }
            : { x: 0, y: Math.sign(y) };
      }
    }
    neighbors.forEach((neighbor, side) => {
      if (!isLine[side]) {
        const reach = (side ? 1 : -1) * lengths[side];
        setPoint(path, neighbor, {
          x: point.x + direction.x * reach,
          y: point.y + direction.y * reach,
        });
      }
    });
    path.pointTypes[index] = VarPackedPath.ON_CURVE | VarPackedPath.SMOOTH_FLAG;
  },

  "handle-tilted": (path, { points: [index], anchor, direction }) => {
    const handle = pointAt(path, index);
    const point = pointAt(path, anchor);
    path.setPointPosition(
      index,
      direction === "horizontal" ? handle.x : point.x,
      direction === "horizontal" ? point.y : handle.y
    );
  },

  "handle-long": (path, { points: [index], segment }) => {
    const points = segment.map((i) => pointAt(path, i));
    const { apex, isSCurve } = computeApex(...points);
    if (apex && !isSCurve) {
      setPoint(path, index, apex);
    }
  },

  "handles-short": (path, { segment }) => setTension(path, segment, () => GOOD_TENSION),

  "handles-uneven": (path, { segment }) =>
    setTension(path, segment, ([a, b]) => (a + b) / 2),

  "extreme-missing": (path, { contourIndex, segmentIndex, t }) => {
    const segment = [...path.iterContourDecomposedSegments(contourIndex)][segmentIndex];
    if (segment) {
      insertPoint(path, { contourIndex, segmentIndex, t, segment });
    }
  },
};

function moveToOvershoot(path, { points: [index], targetY }) {
  movePoint(path, index, 0, targetY - pointAt(path, index).y);
}

export function canFix(finding) {
  return finding.level !== "good" && finding.kind in fixes;
}

/** Apply the fix for a finding to a path, in place. */
export function fixFinding(path, finding) {
  if (!canFix(finding) || finding.points.some((index) => index >= path.numPoints)) {
    return false;
  }
  fixes[finding.kind](path, finding);
  return true;
}

// ----------------------------------------------------------------------------
// Texts

const units = (value) => {
  const rounded = Math.round(Math.abs(value) * 10) / 10;
  return rounded === 1
    ? translateText("%0 unit", rounded)
    : translateText("%0 units", rounded);
};

/** A few words for the label on the canvas. */
export function describeShort({ kind, metric, offset, tilt, touches }) {
  switch (kind) {
    case "line-on-line":
      return translateText("on %0", metric.label);
    case "line-off-line":
    case "round-short":
    case "round-far":
      return offset > 0
        ? translateText("%0 above %1", units(offset), metric.label)
        : translateText("%0 below %1", units(offset), metric.label);
    case "line-tilted":
      return touches
        ? translateText("one end off %0", metric.label)
        : translateText("tilted %0", units(tilt));
    case "round-flat":
      return translateText("no overshoot");
    case "round-overshoot":
      return translateText("overshoot %0", units(offset));
    case "kink":
      return translateText("small kink");
    case "handle-tilted":
      return translateText("handle not straight");
    case "handle-long":
      return translateText("handle too long");
    case "handles-short":
      return translateText("handles very short");
    case "handles-uneven":
      return translateText("uneven handles");
    case "extreme-missing":
      return translateText("point missing here");
  }
  return kind;
}
