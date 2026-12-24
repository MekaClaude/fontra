/**
 * Shared geometry helpers for Triangle Guardian.
 * Computes the Adobe control-point triangle apex, detects S-curves,
 * and tests point-in-triangle containment.
 */

/**
 * Compute the apex where the two handle rays intersect.
 * Ray A: P0 → P1 extended
 * Ray B: P3 → P2 extended
 *
 * Returns { apex: {x,y}|null, isSCurve: boolean }
 */
export function computeApex(P0, P1, P2, P3) {
  const d1x = P1.x - P0.x;
  const d1y = P1.y - P0.y;
  const d2x = P2.x - P3.x;
  const d2y = P2.y - P3.y;
  const denom = d1x * d2y - d1y * d2x;

  if (Math.abs(denom) < 1e-6) {
    // Parallel control-point vectors: treat as an S-curve when the handles
    // sit on opposite sides of the baseline (matches the built-in tool, so
    // the plugin no longer silently skips these segments).
    const baselineX = P3.x - P0.x;
    const baselineY = P3.y - P0.y;
    const cross1 = d1x * baselineY - d1y * baselineX;
    const cross2 = d2x * baselineY - d2y * baselineX;
    const isSCurve = cross1 * cross2 < 0;
    return { apex: null, isSCurve };
  }

  const dx = P3.x - P0.x;
  const dy = P3.y - P0.y;
  const t = (dx * d2y - dy * d2x) / denom;
  const s = (dx * d1y - dy * d1x) / denom;

  const isSCurve = t < 0 || s < 0;
  const apex = { x: P0.x + t * d1x, y: P0.y + t * d1y };

  return { apex, isSCurve };
}

/**
 * Test whether a point lies inside or on the boundary of triangle ABC.
 * Uses the sign-of-cross-product method with a small epsilon tolerance.
 */
export function pointInTriangle(pt, A, B, C, eps = 0.5) {
  function sign(ax, ay, bx, by, cx, cy) {
    return (ax - cx) * (by - cy) - (bx - cx) * (ay - cy);
  }
  const d1 = sign(pt.x, pt.y, A.x, A.y, B.x, B.y);
  const d2 = sign(pt.x, pt.y, B.x, B.y, C.x, C.y);
  const d3 = sign(pt.x, pt.y, C.x, C.y, A.x, A.y);
  const hasNeg = d1 < -eps || d2 < -eps || d3 < -eps;
  const hasPos = d1 > eps || d2 > eps || d3 > eps;
  return !(hasNeg && hasPos);
}

/**
 * Check if a cubic segment is degenerate and should be skipped.
 */
export function isDegenerate(P0, P1, P2, P3) {
  // Zero-length segment
  if (P0.x === P3.x && P0.y === P3.y) return true;
  // Zero-length handle at start
  if (P0.x === P1.x && P0.y === P1.y) return true;
  // Zero-length handle at end
  if (P3.x === P2.x && P3.y === P2.y) return true;
  return false;
}

/**
 * Draw a line between two points.
 */
export function drawLine(ctx, a, b) {
  ctx.moveTo(a.x, a.y);
  ctx.lineTo(b.x, b.y);
}

// How far (in font units) a handle may reach past the apex before it counts.
// Handles are stored on whole units, so a perfect one can be off by a fraction.
const TOLERANCE = 0.75;

/**
 * Analyze one cubic segment. This is the only definition of "violation": the
 * canvas, the list, the font check and the fix all use it.
 *
 * Each handle lies on the ray from its on-curve point to the apex, so it is
 * outside the triangle exactly when it is longer than that ray.
 *
 * Returns null for a segment without a triangle, or
 * { apex, isSCurve, p1Outside, p2Outside }.
 */
export function analyzeSegment([P0, P1, P2, P3]) {
  if (isDegenerate(P0, P1, P2, P3)) {
    return null;
  }
  const { apex, isSCurve } = computeApex(P0, P1, P2, P3);
  if (!apex && !isSCurve) {
    return null;
  }
  const isOutside = (onCurve, handle) =>
    !isSCurve &&
    Math.hypot(handle.x - onCurve.x, handle.y - onCurve.y) >
      Math.hypot(apex.x - onCurve.x, apex.y - onCurve.y) + TOLERANCE;
  return {
    apex,
    isSCurve,
    p1Outside: isOutside(P0, P1),
    p2Outside: isOutside(P3, P2),
  };
}

/** All cubic segments of a path that break the guideline, or are S-curves. */
export function findIssues(path) {
  const issues = [];
  for (let contour = 0; contour < path.numContours; contour++) {
    let segmentIndex = -1;
    for (const segment of path.iterContourDecomposedSegments(contour)) {
      segmentIndex++;
      if (segment.type !== "cubic" || segment.points.length !== 4) {
        continue;
      }
      const result = analyzeSegment(segment.points);
      if (result && (result.isSCurve || result.p1Outside || result.p2Outside)) {
        issues.push({
          ...result,
          contour,
          segment: segmentIndex,
          pointIndices: [...segment.parentPointIndices],
        });
      }
    }
  }
  return issues;
}

/**
 * Shorten the handles that reach past the apex. Each keeps its direction, so
 * smooth points stay smooth. S-curves are left alone: they need a new
 * on-curve point, which is a design decision.
 *
 * `pointIndices` limits the fix to the segment with those points.
 * Returns the number of handles that were moved.
 */
export function fixPath(path, pointIndices = null) {
  const wanted = pointIndices?.join();
  let count = 0;
  for (const issue of findIssues(path)) {
    if (
      issue.isSCurve ||
      issue.pointIndices.length !== 4 ||
      (wanted && issue.pointIndices.join() !== wanted)
    ) {
      continue;
    }
    const [, i1, i2] = issue.pointIndices;
    for (const [outside, index] of [
      [issue.p1Outside, i1],
      [issue.p2Outside, i2],
    ]) {
      if (outside) {
        // The apex is on the handle's own line, so its direction stays.
        path.setPointPosition(
          index,
          Math.round(issue.apex.x),
          Math.round(issue.apex.y)
        );
        count++;
      }
    }
  }
  return count;
}
