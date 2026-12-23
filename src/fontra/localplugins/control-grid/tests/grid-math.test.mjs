import test from "node:test";
import assert from "node:assert/strict";

import {
  axisLines,
  evenlySpacedLines,
  MAX_LINES,
  snapLinesToMetrics,
} from "../grid-math.js";

const positions = (lines) => lines.map((line) => line.position);

test("lines start at the offset and step by the spacing", () => {
  const lines = axisLines({ min: -10, max: 110, spacing: 50, offset: 0 });
  assert.deepEqual(positions(lines), [0, 50, 100]);
  assert.deepEqual(
    lines.map((line) => line.index),
    [0, 1, 2]
  );
});

test("the offset shifts the whole grid", () => {
  const lines = axisLines({ min: 0, max: 100, spacing: 50, offset: 25 });
  assert.deepEqual(positions(lines), [25, 75]);
});

test("lines on the exact view edges are kept", () => {
  const lines = axisLines({ min: 0, max: 100, spacing: 50 });
  assert.deepEqual(positions(lines), [0, 50, 100]);
});

test("negative indices can be major too", () => {
  const lines = axisLines({
    min: -100,
    max: 0,
    spacing: 10,
    majorEvery: 5,
  });
  const majors = lines.filter((line) => line.major).map((line) => line.index);
  assert.deepEqual(majors, [-10, -5, 0]);
});

test("majorEvery 0 disables major lines", () => {
  const lines = axisLines({ min: 0, max: 100, spacing: 10, majorEvery: 0 });
  assert.equal(lines.some((line) => line.major), false);
});

test("invalid spacing or range yields no lines", () => {
  assert.deepEqual(axisLines({ min: 0, max: 100, spacing: 0 }), []);
  assert.deepEqual(axisLines({ min: 0, max: 100, spacing: -5 }), []);
  assert.deepEqual(axisLines({ min: 100, max: 0, spacing: 10 }), []);
  assert.deepEqual(axisLines({ min: NaN, max: 100, spacing: 10 }), []);
});

test("a tiny spacing over a huge range is capped", () => {
  const lines = axisLines({ min: -1e9, max: 1e9, spacing: 1e-6 });
  assert.equal(lines.length, MAX_LINES);
});

test("evenly spaced lines include both edges", () => {
  const lines = evenlySpacedLines({ min: 0, max: 600, count: 7 });
  assert.deepEqual(positions(lines), [0, 100, 200, 300, 400, 500, 600]);
});

test("evenly spaced lines pin the last line to the edge", () => {
  const lines = evenlySpacedLines({ min: 0, max: 100, count: 3 });
  assert.deepEqual(positions(lines), [0, 50, 100]);
});

test("a single evenly spaced line sits on the lower edge", () => {
  const lines = evenlySpacedLines({ min: 25, max: 125, count: 1 });
  assert.deepEqual(positions(lines), [25]);
});

test("evenly spaced majors are counted from the lower edge", () => {
  const lines = evenlySpacedLines({ min: 0, max: 60, count: 7, majorEvery: 3 });
  assert.deepEqual(
    lines.filter((line) => line.major).map((line) => line.index),
    [0, 3, 6]
  );
});

test("invalid ranges or counts yield no evenly spaced lines", () => {
  assert.deepEqual(evenlySpacedLines({ min: 0, max: 0, count: 5 }), []);
  assert.deepEqual(evenlySpacedLines({ min: 0, max: 100, count: 0 }), []);
  assert.deepEqual(evenlySpacedLines({ min: NaN, max: 100, count: 5 }), []);
});

test("an absurd evenly spaced line count is capped", () => {
  const lines = evenlySpacedLines({ min: 0, max: 100, count: 1e9 });
  assert.equal(lines.length, MAX_LINES);
});

test("a line near a metric snaps onto it", () => {
  const lines = [
    { index: 0, position: 0 },
    { index: 1, position: 98 },
    { index: 2, position: 200 },
  ];
  const snapped = snapLinesToMetrics(lines, [100], 5);
  assert.deepEqual(positions(snapped), [0, 100, 200]);
  assert.equal(snapped[1].snapped, true);
});

test("a line far from any metric stays put", () => {
  const lines = [
    { index: 0, position: 0 },
    { index: 1, position: 150 },
  ];
  assert.deepEqual(positions(snapLinesToMetrics(lines, [100], 5)), [0, 150]);
});

test("the closest metric wins when two compete for one line", () => {
  const lines = [{ index: 0, position: 100 }];
  assert.deepEqual(positions(snapLinesToMetrics(lines, [102, 99], 5)), [99]);
});

test("a zero threshold leaves lines unchanged", () => {
  const lines = [{ index: 0, position: 99 }];
  assert.deepEqual(positions(snapLinesToMetrics(lines, [100], 0)), [99]);
});
