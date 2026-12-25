import assert from "node:assert/strict";
import test from "node:test";

const storage = new Map();
globalThis.localStorage = {
  getItem: (key) => storage.get(key) ?? null,
  setItem: (key, value) => void storage.set(key, String(value)),
};

const store = await import("../grid-store.js");
const { layerDef, registerLayer } = await import("../grid-layer.js");

function draw(settings) {
  store.state.settings = { ...store.defaultSettings(), ...settings };
  const calls = { strokes: 0, lines: [], rect: null };
  let start;
  const context = {
    beginPath() {},
    moveTo: (x, y) => (start = [x, y]),
    lineTo: (x, y) => calls.lines.push([...start, x, y]),
    stroke: () => calls.strokes++,
    strokeRect: (...rect) => (calls.rect = rect),
  };
  layerDef.draw({
    context,
    positionedGlyph: {
      glyphName: "n",
      x: 0,
      y: 0,
      glyph: { xAdvance: 600, bounds: { xMin: 60, xMax: 540 } },
    },
    model: {
      fontSourceInstance: {
        lineMetricsHorizontalLayout: {
          ascender: { value: 750 },
          xHeight: { value: 500 },
          baseline: { value: 0 },
          descender: { value: -250 },
        },
      },
    },
    controller: {
      magnification: 1,
      getViewBox: () => ({ xMin: 0, yMin: 0, xMax: 1000, yMax: 1000 }),
    },
  });
  return calls;
}

const columns = (calls) => calls.lines.filter((l) => l[0] === l[2]).map((l) => l[0]);
const rows = (calls) => calls.lines.filter((l) => l[1] === l[3]).map((l) => l[1]);

test("the letter box uses the font's own ascender and descender", () => {
  assert.deepEqual(draw({ padding: 0 }).rect, [0, -250, 600, 1000]);
});

test("rows snap to line metrics, columns to the outline and not to heights", () => {
  const calls = draw({ padding: 0, snap: true, majorEvery: 0, rowLines: 8 });
  assert.ok(rows(calls).includes(500), "x-height");
  assert.ok(rows(calls).includes(0), "baseline");
  // Lines are 100 apart: 100 is 40 from the left edge of the outline (60),
  // which is outside the snapping distance, so the columns stay put.
  assert.deepEqual(columns(calls), [0, 100, 200, 300, 400, 500, 600]);
  const fine = draw({ padding: 0, snap: true, majorEvery: 0, columnLines: 5 });
  assert.deepEqual(columns(fine), [0, 150, 300, 450, 600]);
  const near = draw({ padding: 0, snap: true, majorEvery: 0, columnLines: 10 });
  assert.ok(columns(near).includes(60) && columns(near).includes(540));
});

test("a dense grid is drawn with one stroke per color", () => {
  const calls = draw({ letterBox: false, columnSpacing: 10, rowSpacing: 10 });
  assert.ok(calls.lines.length > 190);
  assert.equal(calls.strokes, 4);
});

test("damaged settings fall back to the defaults", () => {
  storage.set(
    "fontra.controlGrid.bad",
    JSON.stringify({ glyphStates: null, columnLines: "x", padding: -5, boxColor: 3, rowLines: 9 })
  );
  store.setProject("bad");
  const { settings } = store.state;
  assert.equal(settings.columnLines, 7);
  assert.equal(settings.padding, 0);
  assert.equal(settings.boxColor, "#FF9F43");
  assert.equal(settings.rowLines, 9);
  assert.equal(store.glyphEnabled("a"), true);
});

test("presets round-trip and leave the hidden glyphs alone", () => {
  store.state.settings = { ...store.defaultSettings(), rowLines: 21 };
  store.setGlyphEnabled("a", false);
  assert.equal(store.savePreset("Mine"), true);
  assert.equal(store.savePreset("Thirds"), false);
  assert.equal(store.applyPreset("Thirds"), true);
  assert.equal(store.state.settings.columnLines, 4);
  assert.equal(store.applyPreset("Mine"), true);
  assert.equal(store.state.settings.rowLines, 21);
  store.resetSettings();
  assert.equal(store.glyphEnabled("a"), false);
  assert.equal(store.deletePreset("Mine"), true);
  assert.equal(store.applyPreset("Mine"), false);
});

test("a layer the user switched off stays off", () => {
  const toggles = [];
  registerLayer({
    visualizationLayers: { definitions: [], toggle: (id, on) => toggles.push(on) },
    visualizationLayersSettings: { model: { [layerDef.identifier]: false } },
  });
  assert.deepEqual(toggles, [false]);
});

test("grid lines are offered for snapping only when asked for", async () => {
  const { getSnapLines } = await import("../grid-layer.js");
  const { state, defaultSettings } = await import("../grid-store.js");
  const info = {
    positionedGlyph: { glyphName: "a", x: 0, y: 0, glyph: { xAdvance: 600 } },
    model: { fontSourceInstance: null },
  };
  state.settings = defaultSettings();
  assert.equal(getSnapLines(info), null);
  state.settings = {
    ...defaultSettings(),
    snapPoints: true,
    letterBox: false,
    columnSpacing: 100,
    rowSpacing: 500,
  };
  const { x, y } = getSnapLines(info);
  assert.ok(x.includes(300) && x.includes(600));
  assert.deepEqual(y, [-1000, -500, 0, 500, 1000, 1500, 2000]);
  state.settings.glyphStates = { a: false };
  assert.equal(getSnapLines(info), null);
  state.settings = defaultSettings();
});
