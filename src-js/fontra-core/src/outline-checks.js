// Outline quality checks and fixes for Fontra paths.
//
// The checks work on VarPackedPath (or anything with the same contour and
// point API): missing axis extremes, wrong contour direction (outer contours
// should be clockwise, counters counter-clockwise), tiny segments and open
// contours.

import { insertPoint } from "./path-functions.js";

const EPSILON = 1e-9;
const ROOT_EPSILON = 1e-4;
const BOUNDARY_TOLERANCE = 0.5; // font units

function dist(a, b) {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

function cubicAt(p0, p1, p2, p3, t) {
  const mt = 1 - t;
  const a = mt * mt * mt;
  const b = 3 * mt * mt * t;
  const c = 3 * mt * t * t;
  const d = t * t * t;
  return {
    x: a * p0.x + b * p1.x + c * p2.x + d * p3.x,
    y: a * p0.y + b * p1.y + c * p2.y + d * p3.y,
  };
}

function quadAt(p0, p1, p2, t) {
  const mt = 1 - t;
  const a = mt * mt;
  const b = 2 * mt * t;
  const c = t * t;
  return {
    x: a * p0.x + b * p1.x + c * p2.x,
    y: a * p0.y + b * p1.y + c * p2.y,
  };
}

function quadraticRoots(a, b, c) {
  if (Math.abs(a) < 1e-12) {
    if (Math.abs(b) < 1e-12) {
      return [];
    }
    return [-c / b];
  }
  const discriminant = b * b - 4 * a * c;
  if (discriminant < 0) {
    return [];
  }
  const sqrtD = Math.sqrt(discriminant);
  return [(-b + sqrtD) / (2 * a), (-b - sqrtD) / (2 * a)];
}

function axisDerivativeRoots(p0, p1, p2, p3, type) {
  if (type === "quad") {
    const denominator = p2 - 2 * p1 + p0;
    if (Math.abs(denominator) < 1e-12) {
      return [];
    }
    return [(p0 - p1) / denominator];
  }
  // cubic: B'(t)/3 = A t^2 + B t + C
  const A = -p0 + 3 * p1 - 3 * p2 + p3;
  const B = 2 * (p0 - 2 * p1 + p2);
  const C = p1 - p0;
  return quadraticRoots(A, B, C);
}

function findAxisExtremaT(pointCoords, type, axis) {
  const [p0, p1, p2, p3] = pointCoords;
  const roots =
    type === "cubic"
      ? axisDerivativeRoots(p0[axis], p1[axis], p2[axis], p3[axis], "cubic")
      : axisDerivativeRoots(p0[axis], p1[axis], p2[axis], undefined, "quad");
  return roots.filter(
    (t) => Number.isFinite(t) && t > ROOT_EPSILON && t < 1 - ROOT_EPSILON
  );
}

function pointOnSegment(points, type, t) {
  if (type === "cubic") {
    return cubicAt(points[0], points[1], points[2], points[3], t);
  }
  return quadAt(points[0], points[1], points[2], t);
}

// Find curve extremes that are not represented by a point yet.
// Returns [{contourIndex, segmentIndex, t, x, y, horizontal, vertical}].
export function findMissingExtremes(path, tolerance = 1) {
  const result = [];
  for (let contourIndex = 0; contourIndex < path.numContours; contourIndex++) {
    const contourPoints = Array.from(path._iterPointsOfContour(contourIndex));
    const segments = [...path.iterContourDecomposedSegments(contourIndex)];
    for (let segmentIndex = 0; segmentIndex < segments.length; segmentIndex++) {
      const segment = segments[segmentIndex];
      const type = segment.type;
      if (type !== "cubic" && type !== "quad") {
        continue;
      }
      const points = segment.points;
      if (
        (type === "cubic" && points.length !== 4) ||
        (type === "quad" && points.length !== 3)
      ) {
        continue;
      }
      const coords = points.map((p) => [p.x, p.y]);
      const xRoots = findAxisExtremaT(coords, type, 0);
      const yRoots = findAxisExtremaT(coords, type, 1);

      const candidates = new Map();
      for (const t of xRoots) {
        candidates.set(t, { t, vertical: true, horizontal: false });
      }
      for (const t of yRoots) {
        let found = false;
        for (const existing of candidates.values()) {
          if (Math.abs(existing.t - t) < 1e-6) {
            existing.horizontal = true;
            found = true;
            break;
          }
        }
        if (!found) {
          candidates.set(t, { t, vertical: false, horizontal: true });
        }
      }

      for (const candidate of candidates.values()) {
        const pt = pointOnSegment(points, type, candidate.t);
        const hasPoint = contourPoints.some((p) => dist(p, pt) <= tolerance);
        if (hasPoint) {
          continue;
        }
        result.push({
          contourIndex,
          segmentIndex,
          t: candidate.t,
          x: pt.x,
          y: pt.y,
          horizontal: candidate.horizontal,
          vertical: candidate.vertical,
        });
      }
    }
  }
  return result;
}

// Insert missing extremes into the path in-place. Returns the number of
// extremes that were added.
export function addExtremesToPath(path, tolerance = 1) {
  const missing = findMissingExtremes(path, tolerance);
  if (!missing.length) {
    return 0;
  }
  const groups = new Map(); // "contourIndex/segmentIndex" -> items
  for (const item of missing) {
    const key = item.contourIndex + "/" + item.segmentIndex;
    if (!groups.has(key)) {
      groups.set(key, []);
    }
    groups.get(key).push(item);
  }
  const sortedGroups = [...groups.values()].sort((groupA, groupB) => {
    const a = groupA[0];
    const b = groupB[0];
    if (a.contourIndex !== b.contourIndex) {
      return b.contourIndex - a.contourIndex;
    }
    return b.segmentIndex - a.segmentIndex;
  });

  let added = 0;
  for (const items of sortedGroups) {
    const { contourIndex, segmentIndex } = items[0];
    const segments = [...path.iterContourDecomposedSegments(contourIndex)];
    const segment = segments[segmentIndex];
    if (!segment) {
      continue;
    }
    const intersections = items
      .map((item) => ({
        contourIndex,
        segmentIndex,
        t: item.t,
        segment,
      }))
      .sort((a, b) => a.t - b.t)
      .filter((item, index, arr) => index === 0 || item.t - arr[index - 1].t > 1e-7);
    insertPoint(path, intersections[0], ...intersections.slice(1));
    added += intersections.length;
  }
  return added;
}

function signedArea(points) {
  let area = 0;
  for (let i = 0; i < points.length; i++) {
    const a = points[i];
    const b = points[(i + 1) % points.length];
    area += a.x * b.y - b.x * a.y;
  }
  return area / 2;
}

function pointInPolygon(point, polygon) {
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const a = polygon[i];
    const b = polygon[j];
    const intersects =
      a.y > point.y !== b.y > point.y &&
      point.x < ((b.x - a.x) * (point.y - a.y)) / (b.y - a.y) + a.x;
    if (intersects) {
      inside = !inside;
    }
  }
  return inside;
}

const CURVE_FLATTEN_STEPS = 8;

// Approximate a contour with a closed polygon that follows its curves, so that
// a contour with few (or no) on-curve points still has a usable shape.
function flattenContour(path, contourIndex) {
  const polygon = [];
  for (const { type, points } of path.iterContourDecomposedSegments(contourIndex)) {
    if (!polygon.length) {
      polygon.push({ x: points[0].x, y: points[0].y });
    }
    if (type === "cubic" || type === "quad") {
      for (let step = 1; step < CURVE_FLATTEN_STEPS; step++) {
        polygon.push(pointOnSegment(points, type, step / CURVE_FLATTEN_STEPS));
      }
    }
    const lastPoint = points.at(-1);
    polygon.push({ x: lastPoint.x, y: lastPoint.y });
  }
  if (polygon.length > 1 && dist(polygon[0], polygon.at(-1)) < EPSILON) {
    polygon.pop();
  }
  return polygon;
}

// Positive when c is to the left of the line a-b, negative when it is to the
// right, and zero when it is on the line.
function sideOfLine(a, b, c) {
  const cross = (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);
  const length = dist(a, b);
  return length < EPSILON || Math.abs(cross) / length < BOUNDARY_TOLERANCE
    ? 0
    : Math.sign(cross);
}

function isOnPolygonBoundary(point, polygon) {
  return polygon.some((a, i) => {
    const b = polygon[(i + 1) % polygon.length];
    if (
      point.x < Math.min(a.x, b.x) - BOUNDARY_TOLERANCE ||
      point.x > Math.max(a.x, b.x) + BOUNDARY_TOLERANCE ||
      point.y < Math.min(a.y, b.y) - BOUNDARY_TOLERANCE ||
      point.y > Math.max(a.y, b.y) + BOUNDARY_TOLERANCE
    ) {
      return false;
    }
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const lengthSquared = dx * dx + dy * dy;
    const t = lengthSquared
      ? Math.max(
          0,
          Math.min(1, ((point.x - a.x) * dx + (point.y - a.y) * dy) / lengthSquared)
        )
      : 0;
    return dist(point, { x: a.x + t * dx, y: a.y + t * dy }) < BOUNDARY_TOLERANCE;
  });
}

function polygonsCross(polygonA, polygonB) {
  return polygonA.some((a1, i) => {
    const a2 = polygonA[(i + 1) % polygonA.length];
    const xMin = Math.min(a1.x, a2.x);
    const yMin = Math.min(a1.y, a2.y);
    const xMax = Math.max(a1.x, a2.x);
    const yMax = Math.max(a1.y, a2.y);
    return polygonB.some((b1, j) => {
      const b2 = polygonB[j + 1 < polygonB.length ? j + 1 : 0];
      // Most edges are far apart: rule these out cheaply, as the outline checks
      // also run while drawing.
      if (
        (b1.x < xMin && b2.x < xMin) ||
        (b1.x > xMax && b2.x > xMax) ||
        (b1.y < yMin && b2.y < yMin) ||
        (b1.y > yMax && b2.y > yMax)
      ) {
        return false;
      }
      return (
        sideOfLine(a1, a2, b1) * sideOfLine(a1, a2, b2) < 0 &&
        sideOfLine(b1, b2, a1) * sideOfLine(b1, b2, a2) < 0
      );
    });
  });
}

// Whether `inner` lies entirely inside `outer`. Contours that merely overlap,
// such as a stem running into a bowl, are not nested. Touching is allowed.
function isNestedInside(inner, outer) {
  if (
    Math.abs(outer.area) <= Math.abs(inner.area) ||
    inner.bounds.xMin < outer.bounds.xMin - BOUNDARY_TOLERANCE ||
    inner.bounds.yMin < outer.bounds.yMin - BOUNDARY_TOLERANCE ||
    inner.bounds.xMax > outer.bounds.xMax + BOUNDARY_TOLERANCE ||
    inner.bounds.yMax > outer.bounds.yMax + BOUNDARY_TOLERANCE ||
    polygonsCross(inner.points, outer.points)
  ) {
    return false;
  }
  // Also probe the middle of each edge: every corner of `inner` may touch the
  // boundary of `outer`.
  const probes = inner.points.flatMap((a, i) => {
    const b = inner.points[(i + 1) % inner.points.length];
    return [a, { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }];
  });
  let numInside = 0;
  for (const probe of probes) {
    if (isOnPolygonBoundary(probe, outer.points)) {
      continue;
    }
    if (!pointInPolygon(probe, outer.points)) {
      return false;
    }
    numInside++;
  }
  return numInside > 0;
}

// Return contour indices whose winding direction doesn't match their nesting:
// outer contours are expected to be clockwise, holes counter-clockwise.
export function getBadDirectionContourIndices(path) {
  const contours = [];
  for (let contourIndex = 0; contourIndex < path.numContours; contourIndex++) {
    const points = flattenContour(path, contourIndex);
    if (points.length < 3) {
      continue;
    }
    const area = signedArea(points);
    if (Math.abs(area) < EPSILON) {
      continue;
    }
    const xs = points.map((point) => point.x);
    const ys = points.map((point) => point.y);
    const bounds = {
      xMin: Math.min(...xs),
      yMin: Math.min(...ys),
      xMax: Math.max(...xs),
      yMax: Math.max(...ys),
    };
    contours.push({ contourIndex, points, area, bounds });
  }

  const bad = [];
  for (const contour of contours) {
    const depth = contours.filter(
      (other) => other !== contour && isNestedInside(contour, other)
    ).length;
    const shouldBeClockwise = depth % 2 === 0;
    const isClockwise = contour.area < 0;
    if (shouldBeClockwise !== isClockwise) {
      bad.push(contour.contourIndex);
    }
  }
  return bad;
}

// Reverse the point order of a contour in-place. The start point is rotated to
// an on-curve point when needed.
export function reverseContour(path, contourIndex) {
  const contour = path.getUnpackedContour(contourIndex);
  let points;
  if (contour.isClosed && contour.points.length > 1 && !contour.points[0].type) {
    // Keep the start point in place: reversing only the tail changes the
    // direction without moving the start point, so the contour stays
    // compatible with the same contour in other masters.
    points = [contour.points[0], ...contour.points.slice(1).reverse()];
  } else {
    points = contour.points.slice().reverse();
    if (points.length > 1 && points[0].type) {
      const onCurveIndex = points.findIndex((point) => !point.type);
      if (onCurveIndex > 0) {
        const rotated = points
          .slice(onCurveIndex)
          .concat(points.slice(0, onCurveIndex));
        points.length = 0;
        points.push(...rotated);
      }
    }
  }
  path.setUnpackedContour(contourIndex, {
    points,
    isClosed: contour.isClosed,
  });
}

function segmentPolylineLength(points) {
  let length = 0;
  for (let i = 1; i < points.length; i++) {
    length += dist(points[i - 1], points[i]);
  }
  return length;
}

// Find segments whose control polygon is shorter than threshold.
export function findTinySegments(path, threshold = 0.5) {
  const result = [];
  for (let contourIndex = 0; contourIndex < path.numContours; contourIndex++) {
    const segments = [...path.iterContourDecomposedSegments(contourIndex)];
    for (let segmentIndex = 0; segmentIndex < segments.length; segmentIndex++) {
      const segment = segments[segmentIndex];
      const points = segment.points;
      if (!points || points.length < 2) {
        continue;
      }
      const length = segmentPolylineLength(points);
      if (length < threshold) {
        result.push({
          contourIndex,
          segmentIndex,
          length,
          pointIndices: segment.pointIndices,
        });
      }
    }
  }
  return result;
}

// Remove tiny segments from the path in-place. Returns the number of tiny
// segments that were removed.
export function removeTinySegments(path, threshold = 0.5) {
  const tinySegments = findTinySegments(path, threshold);
  if (!tinySegments.length) {
    return 0;
  }
  const removalsByContour = new Map();
  for (const segment of tinySegments) {
    const deleteIndices = removalsByContour.get(segment.contourIndex) || new Set();
    // Delete the trailing on-curve point and the off-curve points belonging to
    // the tiny segment, keeping the leading on-curve point.
    for (const absoluteIndex of segment.pointIndices.slice(1)) {
      const [ci, contourPointIndex] = path.getContourAndPointIndex(absoluteIndex);
      if (ci === segment.contourIndex) {
        deleteIndices.add(contourPointIndex);
      }
    }
    removalsByContour.set(segment.contourIndex, deleteIndices);
  }

  const contourIndices = [...removalsByContour.keys()].sort((a, b) => b - a);
  for (const contourIndex of contourIndices) {
    const deleteIndices = [...removalsByContour.get(contourIndex)].sort(
      (a, b) => b - a
    );
    const numPoints = path.getNumPointsOfContour(contourIndex);
    if (deleteIndices.length >= numPoints) {
      // Every segment of the contour is tiny: the contour is degenerate, so
      // drop it entirely rather than leaving a single stray point behind.
      path.deleteContour(contourIndex);
      continue;
    }
    for (const contourPointIndex of deleteIndices) {
      path.deletePoint(contourIndex, contourPointIndex);
    }
  }
  return tinySegments.length;
}

export function findOpenContours(path) {
  const result = [];
  for (let contourIndex = 0; contourIndex < path.numContours; contourIndex++) {
    if (!path.contourInfo[contourIndex].isClosed) {
      result.push(contourIndex);
    }
  }
  return result;
}

// Run all outline checks and return a summary object. The details are what
// the visualization layer and batch actions need; issueCount is handy for
// badges.
export function checkOutline(path, { threshold = 0.5, tolerance = 1 } = {}) {
  if (!path || !path.numContours) {
    return {
      missingExtremes: [],
      wrongDirectionContours: [],
      tinySegments: [],
      openContours: [],
      hasIssues: false,
      issueCount: 0,
    };
  }
  const missingExtremes = findMissingExtremes(path, tolerance);
  const wrongDirectionContours = getBadDirectionContourIndices(path);
  const tinySegments = findTinySegments(path, threshold);
  const openContours = findOpenContours(path);
  const issueCount =
    missingExtremes.length +
    wrongDirectionContours.length +
    tinySegments.length +
    openContours.length;
  return {
    missingExtremes,
    wrongDirectionContours,
    tinySegments,
    openContours,
    hasIssues: issueCount > 0,
    issueCount,
  };
}

// For the first on-curve point of a contour, used for drawing direction
// markers. Returns undefined when the contour has no on-curve points.
export function getContourStartPoint(path, contourIndex) {
  const start = path.getAbsolutePointIndex(contourIndex, 0);
  const numPoints = path.getNumPointsOfContour(contourIndex);
  for (let i = 0; i < numPoints; i++) {
    const point = path.getPoint(start + i);
    if (point && !point.type) {
      return point;
    }
  }
  return undefined;
}
