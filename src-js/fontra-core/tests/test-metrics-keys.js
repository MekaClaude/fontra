import { assert } from "chai";
import { recordChanges } from "../src/change-recorder.js";
import {
  METRICS_KEYS_KEY,
  applyMetricsKeyDelta,
  formatMetricsKey,
  getMetricsKeyReferences,
  getMetricsKeys,
  normalizeMetricsExpression,
  normalizeMetricsKeyInput,
  setMetricsKey,
} from "../src/metrics-keys.js";

describe("metrics-keys", () => {
  it("normalizes key input", () => {
    assert.equal(normalizeMetricsKeyInput("= H + 10 "), "H + 10");
    assert.equal(normalizeMetricsKeyInput("H+10"), "H+10");
    assert.equal(normalizeMetricsKeyInput(null), "");
    assert.equal(formatMetricsKey("H+10"), "=H+10");
  });

  it("normalizes Glyphs-style opposite sidebearing", () => {
    assert.equal(normalizeMetricsExpression("|o", "leftMargin"), "o!");
    assert.equal(normalizeMetricsExpression("=o+|o", "rightMargin"), "o+o!");
    // no "!" conversion for advance width
    assert.equal(normalizeMetricsExpression("|o", "xAdvance"), "|o");
  });

  it("stores and removes metric keys in customData", () => {
    const glyph = { customData: {} };
    setMetricsKey(glyph, "xAdvance", "=H+10");
    assert.deepEqual(getMetricsKeys(glyph), { xAdvance: "H+10" });
    assert.equal(glyph.customData[METRICS_KEYS_KEY].xAdvance, "H+10");
    setMetricsKey(glyph, "xAdvance", "");
    assert.isUndefined(glyph.customData[METRICS_KEYS_KEY]);
    assert.deepEqual(glyph.customData, {});
  });

  it("unlinking a missing key does not throw inside a change record", () => {
    const root = { glyph: { customData: {} } };
    recordChanges(root, (root) => setMetricsKey(root.glyph, "xAdvance", ""));
    assert.deepEqual(root.glyph.customData, {});
  });

  it("does not record a change when the key is unchanged", () => {
    const glyph = { customData: { [METRICS_KEYS_KEY]: { leftMargin: "80" } } };
    const keysBefore = glyph.customData[METRICS_KEYS_KEY];
    setMetricsKey(glyph, "leftMargin", "80");
    assert.equal(glyph.customData[METRICS_KEYS_KEY], keysBefore);
  });

  it("finds referenced glyphs including sidebearing mirrors", () => {
    const glyphMap = { H: [0x48], o: [0x6f], n: [0x6e] };
    assert.deepEqual(getMetricsKeyReferences("H+10", "xAdvance", glyphMap).sort(), [
      "H",
    ]);
    assert.deepEqual(getMetricsKeyReferences("=|o+n", "leftMargin", glyphMap).sort(), [
      "n",
      "o",
    ]);
    assert.deepEqual(getMetricsKeyReferences("=X+10", "xAdvance", glyphMap).sort(), [
      "X",
    ]);
  });

  it("applies deltas to a layer glyph", () => {
    const moves = [];
    const layerGlyph = {
      xAdvance: 500,
      move(dx, dy) {
        moves.push([dx, dy]);
      },
    };
    applyMetricsKeyDelta(layerGlyph, {
      leftMarginDelta: 20,
      rightMarginDelta: 10,
      xAdvance: 600,
    });
    assert.deepEqual(moves, [[20, 0]]);
    assert.equal(layerGlyph.xAdvance, 600);

    const layerGlyph2 = {
      xAdvance: 500,
      move() {},
    };
    applyMetricsKeyDelta(layerGlyph2, { rightMarginDelta: -10 });
    assert.equal(layerGlyph2.xAdvance, 490);
  });
});
