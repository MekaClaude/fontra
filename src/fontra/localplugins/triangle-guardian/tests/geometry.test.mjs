import { test } from "node:test";
import assert from "node:assert/strict";
import {
  computeApex,
  pointInTriangle,
  isDegenerate,
} from "../triangle-guardian-geometry.js";

test("computeApex: parallel handles on opposite sides are an S-curve", () => {
  // P0=(0,0), P3=(10,0); handles point up and down → parallel-ish S-curve
  const P0 = { x: 0, y: 0 };
  const P1 = { x: 2, y: 5 };
  const P2 = { x: 8, y: -5 };
  const P3 = { x: 10, y: 0 };
  const { apex, isSCurve } = computeApex(P0, P1, P2, P3);
  // denom ~ 0 (parallel vectors); should be flagged as S-curve
  assert.equal(isSCurve, true);
});

test("computeApex: a normal triangle has an apex", () => {
  const P0 = { x: 0, y: 0 };
  const P1 = { x: 2, y: 5 };
  const P2 = { x: 8, y: 5 };
  const P3 = { x: 10, y: 0 };
  const { apex, isSCurve } = computeApex(P0, P1, P2, P3);
  assert.ok(apex !== null);
  assert.equal(isSCurve, false);
});

test("pointInTriangle: a point inside is contained", () => {
  const A = { x: 0, y: 0 };
  const B = { x: 10, y: 0 };
  const C = { x: 5, y: 10 };
  assert.equal(pointInTriangle({ x: 5, y: 3 }, A, B, C), true);
});

test("isDegenerate: zero-length handle is degenerate", () => {
  assert.equal(
    isDegenerate({ x: 0, y: 0 }, { x: 0, y: 0 }, { x: 5, y: 5 }, { x: 10, y: 0 }),
    true
  );
});

const { analyzeSegment, findIssues, fixPath } = await import(
  "../triangle-guardian-geometry.js"
);

function makePath(...segments) {
  const coordinates = segments.flat();
  return {
    coordinates,
    numContours: 1,
    *iterContourDecomposedSegments() {
      yield { type: "line", points: [], parentPointIndices: [] };
      for (let i = 0; i < segments.length; i++) {
        const indices = [0, 1, 2, 3].map((n) => i * 4 + n);
        yield {
          type: "cubic",
          points: indices.map((n) => coordinates[n]),
          parentPointIndices: indices,
        };
      }
    },
    setPointPosition(index, x, y) {
      coordinates[index] = { x, y };
    },
  };
}
const pt = (x, y) => ({ x, y });
const TOO_LONG = [pt(0, 0), pt(0, 150), pt(40, 100), pt(100, 100)];
const GOOD = [pt(0, 0), pt(0, 55), pt(45, 100), pt(100, 100)];
const S_CURVE = [pt(0, 0), pt(20, 50), pt(80, -50), pt(100, 0)];

test("analyzeSegment flags only the handle past the apex", () => {
  const result = analyzeSegment(TOO_LONG);
  assert.deepEqual(
    [result.p1Outside, result.p2Outside, result.isSCurve],
    [true, false, false]
  );
  const good = analyzeSegment(GOOD);
  assert.deepEqual([good.p1Outside, good.p2Outside], [false, false]);
});

test("the tolerance is a distance, whatever the size of the curve", () => {
  const long = (over) => [pt(0, 0), pt(0, 1000 + over), pt(400, 1000), pt(1000, 1000)];
  assert.equal(analyzeSegment(long(0.5)).p1Outside, false);
  assert.equal(analyzeSegment(long(2)).p1Outside, true);
});

test("findIssues lists S-curves with parallel handles and real curve numbers", () => {
  const issues = findIssues(makePath(GOOD, S_CURVE, TOO_LONG));
  assert.deepEqual(
    issues.map(({ segment, isSCurve }) => [segment, isSCurve]),
    [
      [2, true],
      [3, false],
    ]
  );
});

test("fixPath shortens long handles along their direction, once", () => {
  const path = makePath([...TOO_LONG], [...S_CURVE]);
  assert.equal(fixPath(path), 1);
  assert.deepEqual(path.coordinates[1], pt(0, 100));
  assert.deepEqual(path.coordinates.slice(4), S_CURVE);
  assert.equal(fixPath(path), 0);
});
