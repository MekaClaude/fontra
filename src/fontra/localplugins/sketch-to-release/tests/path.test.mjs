import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";
import { charsForStage, runChecks } from "../checks.js";
import {
  STORAGE_KEY,
  emptyRecord,
  filterResources,
  loadRecord,
  saveRecord,
  selfCheckId,
  stageStatus,
  validatePath,
} from "../path.js";
import { sketchSheetSVG } from "../sheet.js";
import { missesExtremes, takeSnapshot } from "../snapshot.js";

const readJSON = async (path) =>
  JSON.parse(await readFile(new URL(path, import.meta.url), "utf8"));
const path = await readJSON("../data/path.json");
const library = await readJSON("../data/library.json");
const course = await readJSON("../../type-design-course/data/course.json");

const glyph = (extra = {}) => ({
  drawn: true,
  lsb: 50,
  rsb: 50,
  yMin: 0,
  yMax: 500,
  openContours: 0,
  missingExtremes: false,
  hasImage: false,
  drawnSources: 1,
  compatible: true,
  ...extra,
});
const font = (extra = {}) => ({
  upm: 1000,
  metrics: { descender: -200, xHeight: 500, capHeight: 700, ascender: 750 },
  info: {},
  kerningPairs: 0,
  sourceCount: 1,
  chars: {},
  ...extra,
});
const check = (spec, state) => runChecks({ checks: [spec] }, font(state))[0];

function memoryStorage(data = {}) {
  return {
    data,
    getItem: (key) => (key in data ? data[key] : null),
    setItem: (key, value) => {
      data[key] = value;
    },
  };
}

test("the shipped path and library are valid", () => {
  assert.deepEqual(validatePath(path, library), []);
  assert.equal(path.stages.length, 12);
});

test("every School lesson the path names exists, under the same title", () => {
  const titles = new Map();
  for (const phase of course.phases) {
    for (const lesson of phase.lessons) {
      titles.set(lesson.id, lesson.title);
      // openLesson() in panel.js relies on this.
      assert.equal(lesson.id.split(".")[0], phase.id);
    }
  }
  for (const id of path.stages.flatMap((stage) => stage.school)) {
    assert.ok(titles.has(id), id);
    assert.equal(path.schoolLessons[id], titles.get(id));
  }
});

test("every step action is one the panel knows", () => {
  for (const step of path.stages.flatMap((stage) => stage.steps)) {
    if (step.action)
      assert.match(
        step.action,
        /^(text:.+|fontinfo:[\w-]+-panel|export|sheet|parts|opentype:[\w.-]+)$/s
      );
  }
});

test("validatePath reports broken references", () => {
  const broken = structuredClone(path);
  broken.stages[0].library.push("nope");
  broken.stages[2].checks[0].type = "magic";
  assert.equal(validatePath(broken, library).length, 2);
});

test("drawn lists what is missing", () => {
  const spec = { type: "drawn", chars: "no" };
  assert.equal(check(spec, { chars: { n: glyph() } }).status, "todo");
  assert.match(check(spec, { chars: { n: glyph() } }).message, /1 of 2.*o$/);
  assert.equal(check(spec, { chars: { n: glyph(), o: glyph() } }).status, "pass");
});

test("metrics must be present and in order", () => {
  const spec = { type: "metrics" };
  assert.equal(check(spec).status, "pass");
  assert.equal(check(spec, { metrics: { xHeight: 500 } }).status, "todo");
  const upside = { descender: 10, xHeight: 500, capHeight: 700, ascender: 750 };
  assert.equal(check(spec, { metrics: upside }).status, "todo");
});

test("design advice is a look, never a todo, once letters are drawn", () => {
  const chars = {
    n: glyph({ lsb: 40 }),
    o: glyph({ lsb: 60, rsb: 20, missingExtremes: true }),
  };
  for (const spec of [
    { type: "extremes", chars: "o" },
    { type: "overshoot", chars: "o", line: "xHeight" },
    { type: "roundTighter", straight: "n", round: "o" },
    { type: "symmetric", chars: "o" },
  ]) {
    assert.equal(check(spec, { chars }).status, "look", spec.type);
  }
});

test("good drawing passes the same checks", () => {
  const chars = {
    n: glyph({ lsb: 60 }),
    o: glyph({ lsb: 40, rsb: 41, yMin: -10, yMax: 510 }),
  };
  for (const spec of [
    { type: "extremes", chars: "o" },
    { type: "overshoot", chars: "o", line: "xHeight" },
    { type: "roundTighter", straight: "n", round: "o" },
    { type: "symmetric", chars: "o" },
    { type: "sidebearings", chars: "no" },
    { type: "closed", chars: "no" },
  ]) {
    assert.equal(check(spec, { chars }).status, "pass", spec.type);
  }
});

test("sources, compatibility, kerning and info", () => {
  assert.equal(check({ type: "sources", min: 2 }).status, "todo");
  assert.equal(check({ type: "sources", min: 2 }, { sourceCount: 2 }).status, "pass");
  const compatible = { type: "compatible", chars: "n" };
  assert.equal(check(compatible, { chars: { n: glyph() } }).status, "todo");
  assert.equal(
    check(compatible, { chars: { n: glyph({ drawnSources: 2 }) } }).status,
    "pass"
  );
  assert.equal(
    check(compatible, { chars: { n: glyph({ drawnSources: 2, compatible: false }) } })
      .status,
    "todo"
  );
  assert.equal(check({ type: "kerning", min: 1 }, { kerningPairs: 3 }).status, "pass");
  assert.equal(
    check({ type: "kerning", min: 1 }, { kerningPairs: null }).status,
    "look"
  );
  const info = { type: "info", fields: { familyName: "family name" } };
  assert.equal(check(info).status, "todo");
  assert.equal(check(info, { info: { familyName: "A" } }).status, "pass");
});

test("a stage is not complete until the font has been read", () => {
  const stage = path.stages.find((s) => s.id === "first-letters");
  const record = emptyRecord();
  stage.selfChecks.forEach((_, i) => (record.self[selfCheckId(stage, i)] = true));
  assert.equal(stageStatus(stage, record, null).complete, false);
  const results = stage.checks.map(() => ({ status: "look" }));
  assert.equal(stageStatus(stage, record, results).complete, true);
  results[0] = { status: "todo" };
  assert.equal(stageStatus(stage, record, results).complete, false);
});

test("each font keeps its own record", () => {
  const storage = memoryStorage();
  saveRecord(storage, "a", { ...emptyRecord(), brief: { name: "A" } });
  saveRecord(storage, "b", { ...emptyRecord(), stageId: "spacing" });
  assert.equal(loadRecord(storage, "a").brief.name, "A");
  assert.equal(loadRecord(storage, "b").stageId, "spacing");
  assert.deepEqual(loadRecord(storage, "__proto__"), emptyRecord());
  saveRecord(storage, "__proto__", { ...emptyRecord(), stageId: "brief" });
  assert.equal(loadRecord(storage, "__proto__").stageId, "brief");
  assert.equal(loadRecord(storage, "a").brief.name, "A");
});

test("damaged progress is ignored", () => {
  for (const bad of ["{", "[]", "null", '{"version":1,"projects":{"a":7}}']) {
    assert.deepEqual(
      loadRecord(memoryStorage({ [STORAGE_KEY]: bad }), "a"),
      emptyRecord()
    );
  }
  assert.equal(saveRecord(null, "a", emptyRecord()), false);
});

test("the library filters combine", () => {
  const books = filterResources(library.resources, { kind: "book", cost: "free" });
  assert.ok(books.length > 0);
  assert.ok(books.every((item) => item.kind === "book" && item.cost === "free"));
  assert.ok(filterResources(library.resources, { query: "kern spacing" }).length < 5);
});

test("the sketch sheet uses the font's lines and escapes its title", () => {
  const svg = sketchSheetSVG({ metrics: { xHeight: 400 }, title: "<b>&", rows: 2 });
  assert.match(svg, /&lt;b&gt;&amp;/);
  assert.equal(svg.match(/<line /g).length, 10);
  assert.doesNotMatch(svg, /NaN|undefined/);
});

const pathOf = (points, isClosed = true) => ({
  pointTypes: points.map((p) => (p.type ? 2 : 0)),
  contourInfo: [{ endPoint: points.length - 1, isClosed }],
  *iterPoints() {
    yield* points;
  },
});

test("missesExtremes compares the curve with its on-curve points", () => {
  const points = [
    { x: 0, y: 0 },
    { x: 50, y: 90, type: "cubic" },
    { x: 100, y: 0 },
  ];
  const bounds = { xMin: 0, yMin: 0, xMax: 100, yMax: 60 };
  assert.equal(missesExtremes(pathOf(points), bounds), true);
  assert.equal(missesExtremes(pathOf(points), { ...bounds, yMax: 0 }), false);
});

test("takeSnapshot reads the default source and skips absent letters", async () => {
  const outline = pathOf([
    { x: 10, y: 0 },
    { x: 90, y: 0 },
    { x: 90, y: 500 },
  ]);
  const still = { path: outline, components: [], backgroundImage: { identifier: "i" } };
  const controller = {
    glyphMap: { n: [110], space: [32] },
    unitsPerEm: 1000,
    defaultSourceIdentifier: "m",
    sources: {
      m: { lineMetricsHorizontalLayout: { xHeight: { value: 480 } } },
      s: { isSparse: true },
    },
    getGlyph: async () => ({
      sources: [{ layerName: "m" }],
      layers: { m: { glyph: still } },
    }),
    getGlyphInstance: async () => ({
      instance: still,
      path: outline,
      components: [],
      bounds: { xMin: 10, yMin: 0, xMax: 90, yMax: 500 },
      leftMargin: 10,
      rightMargin: 12,
    }),
    getFontInfo: async () => ({ familyName: "T" }),
    getKerning: async () => ({ kern: { values: { A: { V: [-40], O: [0, null] } } } }),
  };
  const snapshot = await takeSnapshot(controller, ["n", "o"]);
  assert.deepEqual(Object.keys(snapshot.chars), ["n"]);
  assert.equal(snapshot.chars.n.drawn, true);
  assert.equal(snapshot.chars.n.hasImage, true);
  assert.equal(snapshot.metrics.xHeight, 480);
  assert.equal(snapshot.sourceCount, 1);
  assert.equal(snapshot.kerningPairs, 1);

  controller.getKerning = async () => {
    throw new Error("no tool");
  };
  assert.equal((await takeSnapshot(controller, ["n"])).kerningPairs, null);
});

test("charsForStage lists every character the checks read", () => {
  const spacing = path.stages.find((s) => s.id === "spacing");
  assert.deepEqual(new Set(charsForStage(spacing)), new Set("adhesion"));
});
