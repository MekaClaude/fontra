import assert from "node:assert/strict";
import { test } from "node:test";

import {
  baselineAt,
  findPieces,
  heightAbove,
  inkLevel,
  inkRuns,
  letterAt,
  lineThrough,
  placement,
  toGray,
} from "../scan.js";

/** A white page with black rectangles [left, top, right, bottom]. */
function makePage(width, height, rects, ink = 40, paper = 230) {
  const gray = new Uint8Array(width * height).fill(paper);
  for (const [x0, y0, x1, y1] of rects) {
    for (let y = y0; y < y1; y++) gray.fill(ink, y * width + x0, y * width + x1);
  }
  return { gray, width, height };
}

const corners = ({ xMin, yMin, xMax, yMax }) => [xMin, yMin, xMax, yMax];
const near = (a, b, tolerance = 1e-6) =>
  assert.ok(Math.abs(a - b) <= tolerance, `${a} is not ${b}`);

test("grey, and the level between ink and paper", () => {
  assert.deepEqual(
    [...toGray([0, 0, 0, 255, 255, 255, 255, 255, 0, 0, 0, 0])],
    [0, 255, 255]
  );
  const level = inkLevel(makePage(20, 20, [[5, 5, 10, 10]]).gray);
  assert.ok(level > 40 && level < 230);
  assert.ok(Number.isFinite(inkLevel(new Uint8Array(9).fill(200))), "an empty page");
});

test("pieces touch at corners too, and stay inside the page", () => {
  const page = makePage(20, 20, [
    [2, 2, 5, 5],
    [5, 5, 8, 8],
    [15, 0, 20, 4],
  ]);
  const pieces = findPieces(page, 128, { xMin: -5, yMin: -5, xMax: 99, yMax: 99 });
  assert.deepEqual(
    pieces.map(corners).sort((a, b) => a[0] - b[0]),
    [
      [2, 2, 8, 8],
      [15, 0, 20, 4],
    ]
  );
});

const LINE = { x: 0, y: 100, angle: 0 };

test("a letter is found with its dot, without its neighbours", () => {
  const page = makePage(300, 200, [
    [50, 60, 60, 100], // the stem of an i
    [51, 42, 59, 50], // its dot
    [80, 60, 110, 100], // the next letter
    [50, 0, 60, 14], // a descender of the line above
  ]);
  const at = (x, y) => letterAt(page, 128, LINE, 40, x, y);
  assert.deepEqual(corners(at(55, 80)), [50, 42, 60, 100]);
  assert.deepEqual(corners(at(55, 45)), [50, 42, 60, 100], "from its dot");
  assert.deepEqual(corners(at(95, 90)), [80, 60, 110, 100]);
  assert.equal(at(200, 80), null);
});

test("stems are measured in parts of a pixel", () => {
  const page = makePage(30, 3, [[10, 0, 14, 3]], 0, 200);
  page.gray[30 + 14] = 100; // half inked, at the right edge
  const [[from, to]] = inkRuns(page, 100, 1, 0, 30);
  near(to - from, 4.5, 0.01);
});

test("a line through two clicks", () => {
  const line = lineThrough({ x: 200, y: 110 }, { x: 100, y: 100 });
  near(baselineAt(line, 300), 120);
  near(heightAbove(line, { x: 100, y: 50 }), 50 * Math.cos(line.angle));
  assert.equal(lineThrough({ x: 5, y: 1 }, { x: 5, y: 9 }), null);
});

/** Where a point of the picture comes to in the glyph, as Fontra draws it. */
const inGlyph = ({ crop, scale, translateX, translateY }, x, y) => ({
  x: translateX + x * scale,
  y: translateY + (crop.height - y) * scale,
});

test("a placed letter stands on the baseline, at the wanted size", () => {
  const box = { xMin: 50, yMin: 60, xMax: 90, yMax: 101 }; // overshoots by one pixel
  const placed = placement(box, LINE, 5, 30, 4);
  const { origin } = placed.crop;
  // The point of the page (x, y) is at origin + (x, y) - pivot in the picture.
  const at = (x, y) =>
    inGlyph(placed, origin.x + x - placed.crop.x, origin.y + y - placed.crop.y);
  near(at(50, 100).x, 30);
  near(at(50, 100).y, 0);
  near(at(50, 60).y, 200);
  near(at(50, 101).y, -5);
  near(placed.inkWidth, 200);
});

test("a slanted page is turned level, and a quote keeps its height", () => {
  const line = { x: 0, y: 100, angle: 0.1 };
  const base = baselineAt(line, 70);
  const placed = placement(
    { xMin: 60, yMin: base - 60, xMax: 80, yMax: base - 40 },
    line,
    1,
    0,
    2
  );
  near(inGlyph(placed, 0, placed.crop.origin.y).y, 0);
  assert.ok(
    placed.crop.height >= placed.crop.origin.y,
    "the baseline is in the picture"
  );
});
