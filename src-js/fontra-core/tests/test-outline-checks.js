import { assert } from "chai";
import {
  addExtremesToPath,
  checkOutline,
  findMissingExtremes,
  findOpenContours,
  findTinySegments,
  getBadDirectionContourIndices,
  removeTinySegments,
  reverseContour,
} from "../src/outline-checks.js";
import { VarPackedPath } from "../src/var-path.js";

function makeCirclePath() {
  // A cubic circle centered at (0, 0) with radius 100, clockwise.
  const path = new VarPackedPath();
  const k = 55.228;
  path.moveTo(0, -100);
  path.cubicCurveTo(-k, -100, -100, -k, -100, 0);
  path.cubicCurveTo(-100, k, -k, 100, 0, 100);
  path.cubicCurveTo(k, 100, 100, k, 100, 0);
  path.cubicCurveTo(100, -k, k, -100, 0, -100);
  path.closePath();
  return path;
}

function makeSquarePath(clockwise = true) {
  const path = new VarPackedPath();
  if (clockwise) {
    path.moveTo(0, 0);
    path.lineTo(0, 100);
    path.lineTo(100, 100);
    path.lineTo(100, 0);
  } else {
    path.moveTo(0, 0);
    path.lineTo(100, 0);
    path.lineTo(100, 100);
    path.lineTo(0, 100);
  }
  path.closePath();
  return path;
}

describe("outline-checks", () => {
  it("finds no missing extremes in a well-formed circle", () => {
    const path = makeCirclePath();
    const missing = findMissingExtremes(path, 1);
    assert.equal(missing.length, 0);
  });

  it("finds missing extremes in quadratic curves", () => {
    const path = new VarPackedPath();
    // A single quadratic from (0, 0) to (100, 0); its top is at (50, 50).
    path.moveTo(0, 0);
    path.quadraticCurveTo(50, 100, 100, 0);
    path.closePath();
    const missing = findMissingExtremes(path, 1);
    assert.isTrue(
      missing.some(
        (m) => m.horizontal && Math.abs(m.x - 50) < 1e-6 && Math.abs(m.y - 50) < 1e-6
      )
    );
    assert.equal(addExtremesToPath(path, 1), missing.length);
    assert.equal(findMissingExtremes(path, 1).length, 0);
  });

  it("finds and adds missing extremes", () => {
    const path = new VarPackedPath();
    // A single cubic from (0, 0) to (100, 0) bulging upward; its top is at
    // (50, 75), where y' = 0.
    path.moveTo(0, 0);
    path.cubicCurveTo(0, 100, 100, 100, 100, 0);
    path.closePath();
    const missing = findMissingExtremes(path, 1);
    assert.isTrue(missing.some((m) => m.horizontal));
    assert.isTrue(missing.some((m) => Math.abs(m.x - 50) < 1e-6));
    assert.isTrue(missing.some((m) => Math.abs(m.y - 75) < 1e-6));

    const added = addExtremesToPath(path, 1);
    assert.equal(added, missing.length);
    // All extrema should now be present
    assert.equal(findMissingExtremes(path, 1).length, 0);
    // The original on-curve points are kept and a new on-curve point sits at
    // the top of the curve.
    const points = [...path.iterPoints()];
    assert.isTrue(
      points.some(
        (p) => !p.type && Math.abs(p.x - 50) < 1e-6 && Math.abs(p.y - 75) < 1e-6
      )
    );
  });

  it("adds multiple extremes to a single curve", () => {
    for (const reverse of [false, true]) {
      const path = new VarPackedPath();
      // An S-shaped cubic with two horizontal extremes, and two vertical ones
      // for the loop-like second curve.
      path.moveTo(0, 0);
      path.cubicCurveTo(100, 300, 200, -300, 300, 0);
      path.cubicCurveTo(600, 100, 0, 200, 300, 300);
      path.lineTo(0, 300);
      path.closePath();
      if (reverse) {
        reverseContour(path, 0);
      }
      const missing = findMissingExtremes(path, 1);
      assert.equal(missing.length, 4);
      assert.equal(addExtremesToPath(path, 1), 4);
      assert.equal(findMissingExtremes(path, 1).length, 0);
      const onCurves = [...path.iterPoints()].filter((point) => !point.type);
      for (const { x, y } of missing) {
        assert.isTrue(onCurves.some((p) => Math.hypot(p.x - x, p.y - y) <= 1));
      }
    }
  });

  it("detects wrong contour direction and fixes it", () => {
    const outer = makeSquarePath(false); // counter-clockwise: wrong
    const bad = getBadDirectionContourIndices(outer);
    assert.deepEqual(bad, [0]);
    reverseContour(outer, 0);
    assert.deepEqual(getBadDirectionContourIndices(outer), []);

    const goodOuter = makeSquarePath(true);
    assert.deepEqual(getBadDirectionContourIndices(goodOuter), []);
  });

  it("keeps the start point when reversing a contour", () => {
    const path = makeCirclePath();
    const startBefore = path.getContourPoint(0, 0);
    reverseContour(path, 0);
    const startAfter = path.getContourPoint(0, 0);
    assert.equal(startAfter.x, startBefore.x);
    assert.equal(startAfter.y, startBefore.y);
    // The direction is now wrong (counter-clockwise), so the fix worked.
    assert.deepEqual(getBadDirectionContourIndices(path), [0]);
  });

  it("drops contours that consist only of tiny segments", () => {
    const path = new VarPackedPath();
    path.moveTo(0, 0);
    path.lineTo(0, 0.1);
    path.lineTo(0.1, 0.1);
    path.lineTo(0.1, 0);
    path.closePath();
    assert.equal(path.numContours, 1);
    assert.isAbove(removeTinySegments(path, 1), 0);
    assert.equal(path.numContours, 0);
  });

  function addRect(path, xMin, yMin, xMax, yMax) {
    // clockwise
    path.moveTo(xMin, yMin);
    path.lineTo(xMin, yMax);
    path.lineTo(xMax, yMax);
    path.lineTo(xMax, yMin);
    path.closePath();
  }

  it("doesn't treat overlapping contours as holes", () => {
    // The first point of the second contour is inside the first one
    const corner = new VarPackedPath();
    addRect(corner, 0, 0, 200, 200);
    addRect(corner, 100, 100, 250, 250);
    assert.deepEqual(getBadDirectionContourIndices(corner), []);

    // A cross: no corner of either contour is inside the other
    const cross = new VarPackedPath();
    addRect(cross, 0, 100, 400, 200);
    addRect(cross, 150, 0, 200, 300);
    assert.deepEqual(getBadDirectionContourIndices(cross), []);

    // A bar across the opening of a U: all its corners are inside the U
    const bridge = new VarPackedPath();
    bridge.moveTo(0, 0);
    bridge.lineTo(0, 300);
    bridge.lineTo(100, 300);
    bridge.lineTo(100, 100);
    bridge.lineTo(200, 100);
    bridge.lineTo(200, 300);
    bridge.lineTo(300, 300);
    bridge.lineTo(300, 0);
    bridge.closePath();
    addRect(bridge, 50, 200, 250, 250);
    assert.deepEqual(getBadDirectionContourIndices(bridge), []);
  });

  it("detects the direction of a counter that a stem overlaps", () => {
    const path = new VarPackedPath();
    addRect(path, 0, 0, 300, 300);
    addRect(path, 100, 100, 200, 200);
    addRect(path, 150, -100, 350, 400);
    assert.deepEqual(getBadDirectionContourIndices(path), [1]);
    reverseContour(path, 1);
    assert.deepEqual(getBadDirectionContourIndices(path), []);
  });

  it("treats a contour that touches the outer contour as a hole", () => {
    const path = new VarPackedPath();
    addRect(path, 0, 0, 100, 100);
    addRect(path, 0, 25, 50, 75);
    assert.deepEqual(getBadDirectionContourIndices(path), [1]);
  });

  it("checks contours with only two on-curve points", () => {
    const path = new VarPackedPath();
    path.moveTo(0, 0);
    path.cubicCurveTo(0, 130, 100, 130, 100, 0);
    path.cubicCurveTo(100, -130, 0, -130, 0, 0);
    path.closePath();
    assert.deepEqual(getBadDirectionContourIndices(path), []);
    reverseContour(path, 0);
    assert.deepEqual(getBadDirectionContourIndices(path), [0]);
  });

  it("treats nested contours as holes", () => {
    const path = makeSquarePath(true);
    // Inner square in the same direction as outer is a wrong hole
    path.moveTo(25, 25);
    path.lineTo(25, 75);
    path.lineTo(75, 75);
    path.lineTo(75, 25);
    path.closePath();
    const bad = getBadDirectionContourIndices(path);
    assert.include(bad, 1);
    reverseContour(path, 1);
    assert.deepEqual(getBadDirectionContourIndices(path), []);
  });

  it("finds and removes tiny segments", () => {
    const path = new VarPackedPath();
    path.moveTo(0, 0);
    path.lineTo(100, 0);
    path.lineTo(100, 100);
    path.lineTo(100.1, 100);
    path.lineTo(0, 100);
    path.closePath();
    const tiny = findTinySegments(path, 0.5);
    assert.equal(tiny.length, 1);
    assert.equal(tiny[0].length < 0.5, true);

    const removed = removeTinySegments(path, 0.5);
    assert.equal(removed, 1);
    assert.equal(findTinySegments(path, 0.5).length, 0);
    assert.equal(path.numPoints, 4);
  });

  it("finds open contours", () => {
    const path = new VarPackedPath();
    path.moveTo(0, 0);
    path.lineTo(100, 0);
    path.lineTo(100, 100);
    assert.deepEqual(findOpenContours(path), [0]);
    path.closePath();
    assert.deepEqual(findOpenContours(path), []);
  });

  it("reports an outline summary", () => {
    const path = makeSquarePath(false);
    const summary = checkOutline(path);
    assert.isTrue(summary.hasIssues);
    assert.deepEqual(summary.wrongDirectionContours, [0]);
    assert.equal(
      summary.issueCount,
      summary.missingExtremes.length +
        summary.wrongDirectionContours.length +
        summary.tinySegments.length +
        summary.openContours.length
    );
  });
});
