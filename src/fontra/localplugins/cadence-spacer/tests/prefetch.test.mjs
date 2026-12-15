// tests/prefetch.test.mjs
//
// A run warms the glyph cache in parallel batches ahead of its loop.

import { test } from "node:test";
import assert from "node:assert/strict";

import { PREFETCH_BATCH, prefetchGlyphs } from "../cadence-engine.js";

function recordingController(existing) {
  const calls = [];
  return {
    calls,
    hasGlyph: (name) => existing.has(name),
    loadGlyphs: async (names) => {
      calls.push(names);
    },
  };
}

test("prefetch loads the next batch only at a batch boundary", async () => {
  const names = Array.from({ length: PREFETCH_BATCH + 5 }, (_, i) => `g${i}`);
  const controller = recordingController(new Set(names));
  for (let i = 0; i < names.length; i++) {
    await prefetchGlyphs(controller, names, i);
  }
  assert.equal(controller.calls.length, 2);
  assert.equal(controller.calls[0].length, PREFETCH_BATCH);
  assert.deepEqual(controller.calls[1], names.slice(PREFETCH_BATCH));
});

test("prefetch skips glyphs the font does not have", async () => {
  const controller = recordingController(new Set(["a"]));
  await prefetchGlyphs(controller, ["a", "missing"], 0);
  assert.deepEqual(controller.calls, [["a"]]);
});

test("prefetch is a no-op without loadGlyphs", async () => {
  await prefetchGlyphs({ hasGlyph: () => true }, ["a"], 0);
});
