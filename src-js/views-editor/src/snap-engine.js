// Snapping geometry, free of DOM and editor state, so it can be tested on its
// own and stays cheap: the targets are sorted once when a drag starts, and
// every pointer move is a binary search per axis.

import { VarPackedPath } from "@fontra/core/var-path.js";
import { translateText } from "@fontra/core/translate-text.js";

// When two targets are about equally close, the lower rank wins: a point that
// can sit on the baseline should, even if another point is a hair closer.
const KIND_RANK = {
  straight: 0,
  metric: 0,
  overshoot: 1,
  side: 1,
  guide: 1,
  point: 2,
  handle: 3,
  grid: 3,
};
const RANK_PENALTY = 0.15; // as a fraction of the tolerance

const METRIC_LABELS = {
  baseline: "baseline",
  xHeight: "x-height",
  capHeight: "cap height",
  ascender: "ascender",
  descender: "descender",
};

export function getMetricLabel(name) {
  return translateText(METRIC_LABELS[name] || name);
}

/** The horizontal line metrics as [{ name, label, value, zone }]. */
export function getMetricLines(lineMetrics) {
  const lines = Object.entries(lineMetrics || {})
    .filter(([, metric]) => Number.isFinite(metric?.value))
    .map(([name, metric]) => ({
      name,
      label: getMetricLabel(name),
      value: metric.value,
      zone: Number.isFinite(metric.zone) ? metric.zone : 0,
    }));
  if (!lines.some(({ name }) => name === "baseline")) {
    lines.push({
      name: "baseline",
      label: getMetricLabel("baseline"),
      value: 0,
      zone: 0,
    });
  }
  return lines;
}

class SnapAxis {
  constructor() {
    this._byValue = new Map();
  }

  add(value, kind, label, cross) {
    if (!Number.isFinite(value)) {
      return;
    }
    let target = this._byValue.get(value);
    if (!target) {
      target = { value, kind, label, crosses: [] };
      this._byValue.set(value, target);
    } else if (KIND_RANK[kind] < KIND_RANK[target.kind]) {
      target.kind = kind;
      target.label = label;
    }
    if (cross !== undefined) {
      target.crosses.push(cross);
    }
    this._sorted = null;
  }

  get sorted() {
    if (!this._sorted) {
      this._sorted = [...this._byValue.values()].sort((a, b) => a.value - b.value);
    }
    return this._sorted;
  }

  /** The best target within `tolerance` of `value`, as { target, score }. */
  nearest(value, tolerance) {
    const targets = this.sorted;
    let low = 0;
    let high = targets.length;
    const minimum = value - tolerance;
    while (low < high) {
      const middle = (low + high) >> 1;
      if (targets[middle].value < minimum) {
        low = middle + 1;
      } else {
        high = middle;
      }
    }
    let best = null;
    for (let i = low; i < targets.length; i++) {
      const target = targets[i];
      if (target.value > value + tolerance) {
        break;
      }
      const score =
        Math.abs(target.value - value) / tolerance +
        KIND_RANK[target.kind] * RANK_PENALTY;
      if (!best || score < best.score) {
        best = { target, score };
      }
    }
    return best;
  }
}

/**
 * Collect everything a dragged point can snap to.
 *
 * `excludedPoints` are the points that move along with the drag. `anchorPoint`
 * is the on-curve point of a dragged handle: lining up with it makes the
 * handle exactly horizontal or vertical. A handle ignores the line metrics,
 * they only matter for points that are on the outline. Overshoot is for round
 * shapes: a flat edge belongs on the line itself.
 */
export function buildSnapTargets({
  path,
  componentsPath,
  excludedPoints = new Set(),
  lineMetrics,
  xAdvance,
  guidelines = [],
  extraLines = [],
  anchorPoint,
  isHandle = false,
  allowOvershoot = true,
  options = {},
}) {
  const { metrics = true, points = true, guides = true } = options;
  const x = new SnapAxis();
  const y = new SnapAxis();

  if (anchorPoint) {
    x.add(anchorPoint.x, "straight", translateText("vertical handle"), anchorPoint.y);
    y.add(anchorPoint.y, "straight", translateText("horizontal handle"), anchorPoint.x);
  }

  if (metrics && !isHandle) {
    for (const { label, value, zone } of getMetricLines(lineMetrics)) {
      y.add(value, "metric", label);
      if (zone && allowOvershoot) {
        y.add(value + zone, "overshoot", translateText("%0 overshoot", label));
      }
    }
    x.add(0, "side", translateText("left side"));
    x.add(xAdvance, "side", translateText("right side"));
  }

  if (points) {
    for (const [source, excluded] of [
      [path, excludedPoints],
      [componentsPath, null],
    ]) {
      for (let i = 0; i < (source?.numPoints || 0); i++) {
        const isOffCurve =
          (source.pointTypes[i] & VarPackedPath.POINT_TYPE_MASK) !==
          VarPackedPath.ON_CURVE;
        if (excluded?.has(i) || (isOffCurve && !isHandle)) {
          continue;
        }
        const pointX = source.coordinates[i * 2];
        const pointY = source.coordinates[i * 2 + 1];
        const kind = isOffCurve ? "handle" : "point";
        const label = isOffCurve
          ? translateText("in line with handle")
          : translateText("in line with point");
        x.add(pointX, kind, label, pointY);
        y.add(pointY, kind, label, pointX);
      }
    }
  }

  if (guides) {
    for (const guideline of guidelines) {
      const angle = (((guideline.angle || 0) % 180) + 180) % 180;
      const label = guideline.name || "guideline";
      if (angle === 0) {
        y.add(guideline.y, "guide", label);
      } else if (angle === 90) {
        x.add(guideline.x, "guide", label);
      }
    }
  }

  for (const lines of extraLines) {
    for (const value of lines?.x || []) {
      x.add(value, "grid", lines.label || translateText("grid"));
    }
    for (const value of lines?.y || []) {
      y.add(value, "grid", lines.label || translateText("grid"));
    }
  }

  return { x, y };
}

/**
 * Adjust `delta` so that one of the `sources` lands on a target. Only the
 * given axes snap. Returns the new delta, and for each axis that snapped the
 * target and the source that landed on it.
 */
export function snapDelta(targets, sources, delta, tolerance, axes = ["x", "y"]) {
  const result = { delta: { ...delta }, x: null, y: null };
  if (!(tolerance > 0)) {
    return result;
  }
  for (const axis of axes) {
    let best = null;
    for (const source of sources) {
      const found = targets[axis].nearest(source[axis] + delta[axis], tolerance);
      if (found && (!best || found.score < best.score)) {
        best = { ...found, source };
      }
    }
    if (best) {
      result.delta[axis] = best.target.value - best.source[axis];
      result[axis] = best;
    }
  }
  return result;
}

/**
 * The points that move when `selection` (point indices) is dragged: the
 * selected points, the handles attached to them, and for a handle on a smooth
 * point the handle on the other side.
 */
export function getMovingPoints(path, selectedIndices) {
  const moving = new Set(selectedIndices);
  const typeOf = (index) => path.pointTypes[index] & VarPackedPath.POINT_TYPE_MASK;
  for (const index of selectedIndices) {
    if (!(index < path.numPoints)) {
      continue;
    }
    const isOnCurve = typeOf(index) === VarPackedPath.ON_CURVE;
    for (const [neighbor, direction] of getNeighbors(path, index)) {
      if (isOnCurve) {
        if (typeOf(neighbor) !== VarPackedPath.ON_CURVE) {
          moving.add(neighbor);
        }
      } else if (path.pointTypes[neighbor] & VarPackedPath.SMOOTH_FLAG) {
        const opposite = getNeighbors(path, neighbor).find(([, d]) => d === direction);
        if (opposite && typeOf(opposite[0]) !== VarPackedPath.ON_CURVE) {
          moving.add(opposite[0]);
        }
      }
    }
  }
  return moving;
}

/** Does one of these on-curve points have a handle? */
export function hasCurvePoint(path, pointIndices) {
  return pointIndices.some((index) =>
    getNeighbors(path, index).some(
      ([neighbor]) =>
        (path.pointTypes[neighbor] & VarPackedPath.POINT_TYPE_MASK) !==
        VarPackedPath.ON_CURVE
    )
  );
}

/** The on-curve point next to an off-curve point, or undefined. */
export function getHandleAnchorIndex(path, index) {
  if (
    (path.pointTypes[index] & VarPackedPath.POINT_TYPE_MASK) ===
    VarPackedPath.ON_CURVE
  ) {
    return undefined;
  }
  return getNeighbors(path, index).find(
    ([neighbor]) =>
      (path.pointTypes[neighbor] & VarPackedPath.POINT_TYPE_MASK) ===
      VarPackedPath.ON_CURVE
  )?.[0];
}

/**
 * Is this the handle of a smooth point with a straight line on its other side?
 * Such a handle only slides along the line, so it can't go to a target.
 */
export function isSlidingHandle(path, index) {
  const anchorIndex = getHandleAnchorIndex(path, index);
  if (
    anchorIndex === undefined ||
    !(path.pointTypes[anchorIndex] & VarPackedPath.SMOOTH_FLAG)
  ) {
    return false;
  }
  const other = getNeighbors(path, anchorIndex).find(([i]) => i !== index)?.[0];
  return (
    other !== undefined &&
    (path.pointTypes[other] & VarPackedPath.POINT_TYPE_MASK) === VarPackedPath.ON_CURVE
  );
}

// [[pointIndex, direction]], where direction is -1 or 1. Open contours do not
// wrap around.
function getNeighbors(path, index) {
  const [contourIndex, contourPointIndex] = path.getContourAndPointIndex(index);
  const numPoints = path.getNumPointsOfContour(contourIndex);
  const { isClosed } = path.contourInfo[contourIndex];
  const start = index - contourPointIndex;
  const neighbors = [];
  for (const direction of [-1, 1]) {
    let neighbor = contourPointIndex + direction;
    if (isClosed) {
      neighbor = (neighbor + numPoints) % numPoints;
    }
    if (neighbor >= 0 && neighbor < numPoints && neighbor !== contourPointIndex) {
      neighbors.push([start + neighbor, direction]);
    }
  }
  return neighbors;
}
