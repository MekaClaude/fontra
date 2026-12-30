// Sketches in the font: writing, reading, changes from elsewhere, and moving in the
// sketches that were on this computer.

import { beforeEach, test } from "node:test";
import assert from "node:assert/strict";
import { FakeFontController } from "../../_shared/tests/fake-font-controller.mjs";
import { FONT_KEY, GLYPH_KEY, SketchFontStorage } from "../sketch-font-storage.js";
import {
  STORAGE_KEY_PREFIX,
  addStroke,
  canUndo,
  clearGlyph,
  clearProject,
  packSketch,
  serializeProject,
  setProject,
  strokesFor,
  undoRedo,
  unpackSketch,
} from "../sketch-store.js";

const stroke = (x, color = "#FF5470") => ({
  color,
  width: 24,
  points: [
    [x, 0],
    [x + 10.25, -20.5],
  ],
});

let counter = 0;
let projectId;

beforeEach(() => {
  projectId = `/fonts/Test ${counter++}.fontra`;
  const items = new Map();
  globalThis.localStorage = {
    get length() {
      return items.size;
    },
    key: (i) => [...items.keys()][i],
    getItem: (key) => items.get(key) ?? null,
    setItem: (key, value) => void items.set(key, String(value)),
    removeItem: (key) => void items.delete(key),
  };
});

function open(fontController, id = projectId) {
  const storage = new SketchFontStorage(fontController, id);
  setProject(id, storage.canSave ? () => storage.save() : null);
  return storage;
}

const setLocal = (id, glyphs) =>
  localStorage.setItem(
    STORAGE_KEY_PREFIX + id,
    serializeProject(new Map(Object.entries(glyphs)))
  );

const xs = (glyphName) => strokesFor(projectId, glyphName).map((s) => s.points[0][0]);

const inGlyph = (fontController, glyphName) =>
  unpackSketch(fontController.glyphs[glyphName].customData[GLYPH_KEY]).map(
    (s) => s.points[0][0]
  );

test("a sketch is the same after packing, and has no null", () => {
  const strokes = [stroke(1), { color: "#abc", width: 3.5, points: [[-1.25, 2]] }];
  const packed = packSketch(strokes);
  assert.deepEqual(unpackSketch(JSON.parse(JSON.stringify(packed))), strokes);
  assert.equal(packed.strokes[0].points, "1,0 11.25,-20.5");
  assert.ok(!JSON.stringify(packed).includes("null"));
});

test("damaged sketches are left out, without an error", () => {
  for (const bad of [null, 5, {}, { strokes: 3 }, { strokes: [null, 3, {}] }]) {
    assert.deepEqual(unpackSketch(bad), []);
  }
  const good = packSketch([stroke(1)]).strokes[0];
  for (const points of ["1,", "1,2 x,3", "1,2,3", "", null, ["1"]]) {
    assert.equal(unpackSketch({ strokes: [{ ...good, points }, good] }).length, 1);
  }
});

test("a stroke is written in its glyph, and read again", async () => {
  const font = new FakeFontController({ glyphs: { A: { other: 1 }, B: {} } });
  const storage = open(font);
  addStroke(projectId, "A", stroke(1));
  addStroke(projectId, "A", stroke(2));
  await storage.save();
  assert.deepEqual(inGlyph(font, "A"), [1, 2]);
  assert.equal(font.glyphs.A.customData.other, 1);
  assert.deepEqual(font.writes, ["A"]);
  assert.deepEqual(font.customData, {});

  const again = open(font, "elsewhere");
  assert.equal(again.resolve("A", font.glyphs.A.customData), true);
  assert.equal(again.resolve("A", font.glyphs.A.customData), false);
  assert.equal(strokesFor("elsewhere", "A").length, 2);

  // Undo is saved, too
  undoRedo(projectId);
  await storage.save();
  assert.deepEqual(inGlyph(font, "A"), [1]);
  clearGlyph(projectId, "A");
  await storage.save();
  assert.deepEqual(font.glyphs.A.customData, { other: 1 });
});

test("the sketch of a letter that doesn't exist goes in the glyph once there is one", async () => {
  const font = new FakeFontController();
  const storage = open(font);
  addStroke(projectId, "A", stroke(1));
  await storage.save();
  assert.deepEqual(Object.keys(font.customData[FONT_KEY].glyphs), ["A"]);

  font.glyphs.A = { name: "A", customData: {} };
  storage.resolve("A", font.glyphs.A.customData);
  assert.deepEqual(xs("A"), [1]);
  addStroke(projectId, "A", stroke(2));
  await storage.save();
  assert.deepEqual(inGlyph(font, "A"), [1, 2]);
  assert.deepEqual(font.customData, {});
});

test("changes from elsewhere are shown, and drop the undo steps", async () => {
  const font = new FakeFontController({ glyphs: { A: {}, B: {} } });
  const storage = open(font);
  addStroke(projectId, "A", stroke(1));
  addStroke(projectId, "B", stroke(5));
  await storage.save();
  font.glyphs.A.customData = {}; // back to an older version
  assert.equal(storage.resolve("A", font.glyphs.A.customData), true);
  assert.deepEqual(xs("A"), []);
  undoRedo(projectId);
  assert.deepEqual(xs("B"), []);
  assert.equal(canUndo(projectId), false);
});

test("strokes that were added elsewhere are not overwritten", async () => {
  const font = new FakeFontController({
    glyphs: { A: { [GLYPH_KEY]: packSketch([stroke(1), stroke(2)]) } },
  });
  const storage = open(font);
  // Drawn before the sketch in the font was seen
  addStroke(projectId, "A", stroke(3));
  await storage.save();
  assert.deepEqual(inGlyph(font, "A").sort(), [1, 2, 3]);
  // Another window removes 1 and adds 4, and we add 5
  font.glyphs.A.customData[GLYPH_KEY] = packSketch([stroke(2), stroke(3), stroke(4)]);
  addStroke(projectId, "A", stroke(5));
  await storage.save();
  assert.deepEqual(inGlyph(font, "A").sort(), [2, 3, 4, 5]);
  assert.deepEqual(xs("A").sort(), [2, 3, 4, 5]);
});

test("a stroke that was drawn during a save is saved", async () => {
  const font = new FakeFontController({ glyphs: { A: {} } });
  const storage = open(font);
  addStroke(projectId, "A", stroke(1));
  const first = storage.save();
  addStroke(projectId, "A", stroke(2));
  const second = storage.save();
  await Promise.all([first, second]);
  assert.deepEqual(inGlyph(font, "A"), [1, 2]);
});

test("after a failed save, the next one writes everything", async () => {
  const font = new FakeFontController({ glyphs: { A: {} } });
  const storage = open(font);
  font.error = new Error("no connection");
  addStroke(projectId, "A", stroke(1));
  await assert.rejects(storage.save(), /no connection/);
  storage.resolve("A", font.glyphs.A.customData);
  assert.deepEqual(xs("A"), [1]);
  font.error = null;
  addStroke(projectId, "A", stroke(2));
  await storage.save();
  assert.deepEqual(inGlyph(font, "A"), [1, 2]);
});

test("sketches on this computer move in once, and are kept there", async () => {
  setLocal(projectId, { A: [stroke(1), stroke(2)], X: [stroke(7)] });
  const before = localStorage.getItem(STORAGE_KEY_PREFIX + projectId);
  const font = new FakeFontController({
    glyphs: { A: { [GLYPH_KEY]: packSketch([stroke(2), stroke(3)]) } },
  });
  const storage = open(font);
  assert.equal(await storage.moveIn(), 2);
  assert.deepEqual(inGlyph(font, "A"), [1, 2, 3]);
  assert.deepEqual(Object.keys(font.customData[FONT_KEY].glyphs), ["X"]);

  // Cleared sketches don't come back
  clearProject(projectId);
  await storage.save();
  assert.equal(await new SketchFontStorage(font, projectId).moveIn(), 0);
  assert.deepEqual(font.glyphs.A.customData, {});
  assert.deepEqual(font.customData, {});
  assert.equal(localStorage.getItem(STORAGE_KEY_PREFIX + projectId), before);
});

test("if moving in fails, it is done the next time", async () => {
  setLocal(projectId, { A: [stroke(1)] });
  const font = new FakeFontController({ glyphs: { A: {} } });
  font.error = new Error("no");
  await assert.rejects(open(font).moveIn());
  font.error = null;
  await open(font).moveIn();
  assert.deepEqual(inGlyph(font, "A"), [1]);
});

test("a font that can't be changed keeps its sketches on this computer", async () => {
  setLocal(projectId, { A: [stroke(1)] });
  const font = new FakeFontController({
    glyphs: { A: { [GLYPH_KEY]: packSketch([stroke(2)]) } },
    canStoreCustomData: false,
  });
  const storage = open(font);
  assert.equal(await storage.moveIn(), 0);
  storage.resolve("A", font.glyphs.A.customData);
  assert.deepEqual(xs("A").sort(), [1, 2]);
  assert.deepEqual(font.writes, []);
});

test("sketches of a font that was renamed can be added", async () => {
  setLocal("/fonts/Old name.fontra", { A: [stroke(1)] });
  const font = new FakeFontController({ glyphs: { A: {} } });
  const storage = open(font);
  assert.deepEqual(storage.findOthers(), [
    { projectId: "/fonts/Old name.fontra", glyphCount: 1 },
  ]);
  assert.equal(await storage.addFrom("/fonts/Old name.fontra"), 1);
  assert.equal(await storage.addFrom("/fonts/Old name.fontra"), 0);
  assert.deepEqual(inGlyph(font, "A"), [1]);

  // The other font still gets them, if it is there
  const other = new FakeFontController({ glyphs: { A: {} } });
  assert.equal(await open(other, "/fonts/Old name.fontra").moveIn(), 1);
  assert.deepEqual(storage.findOthers(), []);
});
