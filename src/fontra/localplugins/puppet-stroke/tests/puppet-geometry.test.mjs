// tests/puppet-geometry.test.mjs
//
// The POC exit criteria from docs/puppet-stroke-handwritten-report.md §9,
// rows 1–2: dragging dots/widths must never produce a self-intersecting
// outline, and a width change must stay local (monotone profile, no
// overshoot past neighbouring dots).

import { test } from "node:test";
import assert from "node:assert/strict";

import {
  buildOutline,
  insertDot,
  interpolateStroke,
  signedArea,
  strokeToContour,
  widthAt,
} from "../puppet-geometry.js";

function orient(a, b, c) {
  return (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);
}

function segmentsCross(p1, p2, p3, p4) {
  const o1 = orient(p1, p2, p3);
  const o2 = orient(p1, p2, p4);
  const o3 = orient(p3, p4, p1);
  const o4 = orient(p3, p4, p2);
  return (
    ((o1 > 0 && o2 < 0) || (o1 < 0 && o2 > 0)) &&
    ((o3 > 0 && o4 < 0) || (o3 < 0 && o4 > 0))
  );
}

function isSimplePolygon(ring) {
  const n = ring.length;
  for (let i = 0; i < n; i++) {
    for (let j = i + 2; j < n; j++) {
      if (i === 0 && j === n - 1) continue;
      if (segmentsCross(ring[i], ring[(i + 1) % n], ring[j], ring[(j + 1) % n])) return false;
    }
  }
  return true;
}

function bbox(points) {
  const xs = points.map((p) => p.x);
  const ys = points.map((p) => p.y);
  return {
    xMin: Math.min(...xs),
    xMax: Math.max(...xs),
    yMin: Math.min(...ys),
    yMax: Math.max(...ys),
  };
}

test("crossing helper sanity (known X crosses, disjoint pair does not)", () => {
  assert.equal(
    segmentsCross({ x: 0, y: 0 }, { x: 10, y: 10 }, { x: 0, y: 10 }, { x: 10, y: 0 }),
    true
  );
  assert.equal(
    segmentsCross({ x: 0, y: 0 }, { x: 10, y: 10 }, { x: 20, y: 20 }, { x: 30, y: 30 }),
    false
  );
});

test("interpolation reproduces the end dots exactly", () => {
  const dots = [
    { x: 10, y: 20, w: 30 },
    { x: 110, y: 60, w: 70 },
    { x: 210, y: 20, w: 40 },
  ];
  const samples = interpolateStroke(dots);
  assert.deepEqual(samples[0], dots[0]);
  assert.deepEqual(samples[samples.length - 1], dots[2]);
});

test("width profile is monotone between dots and never overshoots", () => {
  const dots = [
    { x: 0, y: 0, w: 20 },
    { x: 100, y: 0, w: 100 },
    { x: 200, y: 0, w: 35 },
  ];
  let prev = -Infinity;
  for (let t = 0; t <= 1.0001; t += 0.05) {
    const w = widthAt(dots, 0, t);
    assert.ok(w >= 20 && w <= 100, `width ${w} outside [20, 100] at t=${t}`);
    assert.ok(w >= prev, `width decreased at t=${t}`);
    prev = w;
  }
  prev = Infinity;
  for (let t = 0; t <= 1.0001; t += 0.05) {
    const w = widthAt(dots, 1, t);
    assert.ok(w >= 35 && w <= 100, `width ${w} outside [35, 100] at t=${t}`);
    assert.ok(w <= prev, `width increased at t=${t}`);
    prev = w;
  }
  assert.equal(widthAt(dots, 0, 0.5), 60);
});

test("straight stroke outline has the requested width and length", () => {
  const dots = [
    { x: 0, y: 0, w: 50 },
    { x: 200, y: 0, w: 50 },
  ];
  const ring = buildOutline(interpolateStroke(dots));
  const box = bbox(ring);
  assert.ok(Math.abs(box.yMax - box.yMin - 50) < 1, `height ${box.yMax - box.yMin}`);
  assert.ok(Math.abs(box.xMax - box.xMin - 250) < 1, `length ${box.xMax - box.xMin}`);
  const expected = 50 * 200 + Math.PI * 25 * 25;
  assert.ok(Math.abs(Math.abs(signedArea(ring)) - expected) < expected * 0.03);
  assert.ok(isSimplePolygon(ring));
});

test("butt caps do not extend past the end dots", () => {
  const dots = [
    { x: 0, y: 0, w: 40 },
    { x: 160, y: 0, w: 40 },
  ];
  const ring = buildOutline(interpolateStroke(dots), { capStart: "butt", capEnd: "butt" });
  const box = bbox(ring);
  assert.ok(Math.abs(box.xMax - box.xMin - 160) < 1);
});

test("L-shaped spine (tight inner corner) stays a simple polygon", () => {
  const dots = [
    { x: 0, y: 0, w: 60 },
    { x: 0, y: 300, w: 60 },
    { x: 300, y: 300, w: 60 },
  ];
  const ring = buildOutline(interpolateStroke(dots));
  assert.ok(isSimplePolygon(ring), "outline self-intersects at the corner");
  assert.ok(Math.abs(signedArea(ring)) > 0);
});

test("n-arch shoulder with heavy width stays simple (curvature clamp)", () => {
  const dots = [
    { x: 0, y: 0, w: 90 },
    { x: 0, y: 160, w: 90 },
    { x: 170, y: 160, w: 90 },
  ];
  const ring = buildOutline(interpolateStroke(dots));
  assert.ok(isSimplePolygon(ring), "arch outline self-intersects");
});

test("narrow hairpin (width below the arm gap) stays simple", () => {
  const dots = [
    { x: 0, y: 0, w: 50 },
    { x: 60, y: 80, w: 50 },
    { x: 0, y: 160, w: 50 },
  ];
  const ring = buildOutline(interpolateStroke(dots));
  assert.ok(isSimplePolygon(ring), "hairpin outline self-intersects");
});

test("strokeToContour simplifies to a sane closed contour", () => {
  const dots = [
    { x: 0, y: 0, w: 50 },
    { x: 200, y: 0, w: 50 },
  ];
  const contour = strokeToContour(dots);
  assert.ok(contour && contour.isClosed);
  assert.ok(contour.points.length >= 4 && contour.points.length <= 40);
  const box = bbox(contour.points);
  assert.ok(Math.abs(box.yMax - box.yMin - 50) <= 2);
  assert.equal(strokeToContour([{ x: 0, y: 0, w: 10 }]), null);
});

test("insertDot takes the profile width at the insertion point", () => {
  const dots = [
    { x: 0, y: 0, w: 20 },
    { x: 100, y: 0, w: 60 },
  ];
  const out = insertDot(dots, 0, 0.5, 50, 4);
  assert.equal(out.length, 3);
  assert.deepEqual(out[1], { x: 50, y: 4, w: 40 });
});
