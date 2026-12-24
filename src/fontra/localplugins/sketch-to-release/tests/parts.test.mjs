import assert from "node:assert/strict";
import { test } from "node:test";
import { driftText, partPicture } from "../parts-view.js";
import { PARTS, analyseHarmony, analyseParts, inkSpans } from "../parts.js";
import { flattenPath, readOutlines } from "../snapshot.js";

const box = (x1, y1, x2, y2) => [
  [x1, y1],
  [x2, y1],
  [x2, y2],
  [x1, y2],
];
const reversed = (contour) => [...contour].reverse();
const lean = (contours, slope) =>
  contours.map((c) => c.map(([x, y]) => [x + slope * y, y]));

// Block letters: an n of two stems and an arch, an o with a square hole.
const nShape = (stem = 80, arch = 60) => [
  box(50, 0, 50 + stem, 500),
  box(300, 0, 300 + stem, 500),
  box(50, 500 - arch, 300 + stem, 500),
];
const oShape = (side = 88) => [
  box(40, -10, 440, 510),
  reversed(box(40 + side, 50, 440 - side, 450)),
];
const glyph = (contours, xAdvance = 480) => ({ contours, xAdvance });
const font = (chars, extra = {}) => ({ upm: 1000, italicAngle: 0, chars, ...extra });
const part = (result, id) => result.find((entry) => entry.part.id === id);

test("inkSpans joins overlaps and keeps holes open", () => {
  assert.deepEqual(
    inkSpans([box(0, 0, 60, 100), box(40, 0, 100, 100)], 50).map((s) =>
      s.map(Math.round)
    ),
    [[0, 100]]
  );
  assert.equal(inkSpans(oShape(), 250).length, 2);
  assert.equal(inkSpans(oShape(), 250, 1).length, 2);
});

test("the parts of n and o are found", () => {
  const result = analyseParts(font({ n: glyph(nShape()), o: glyph(oShape()) }));
  const value = (id) => Math.round(part(result, id).value);
  assert.equal(value("stem"), 80);
  assert.equal(value("arch"), 60);
  assert.equal(value("straight-white"), 170);
  assert.equal(value("round"), 88);
  assert.equal(value("curve-top"), 60);
  assert.equal(value("straight-space"), 50);
  assert.equal(value("round-space"), 40);
  assert.equal(part(result, "stem").status, "alone");
  assert.equal(part(result, "cap-stem").status, "missing");
});

test("a letter that drifts is named, and a small difference is not", () => {
  const result = analyseParts(
    font({
      n: glyph(nShape(80)),
      h: glyph(nShape(83)),
      u: glyph(nShape(100)),
    })
  );
  const stem = part(result, "stem");
  assert.deepEqual(
    stem.drifting.map((m) => m.letter),
    ["u"]
  );
  assert.equal(stem.status, "look");
  assert.equal(driftText(stem, stem.drifting[0]), "u is 20 thicker");
});

test("an italic is measured like an upright", () => {
  const upright = analyseParts(font({ n: glyph(nShape()), o: glyph(oShape()) }));
  const slope = Math.tan((12 * Math.PI) / 180);
  const italic = analyseParts(
    font(
      { n: glyph(lean(nShape(), slope)), o: glyph(lean(oShape(), slope)) },
      { italicAngle: -12 }
    )
  );
  for (const id of [
    "stem",
    "arch",
    "straight-white",
    "straight-space",
    "round-space",
  ]) {
    assert.ok(Math.abs(part(italic, id).value - part(upright, id).value) < 1, id);
  }
});

test("harmony compares only parts that exist", () => {
  const relations = analyseHarmony(
    analyseParts(font({ n: glyph(nShape(80)), o: glyph(oShape(120)) }))
  );
  const ids = relations.map((relation) => relation.id);
  assert.ok(ids.includes("round-stem") && !ids.includes("cap-stem"));
  assert.equal(relations.find((r) => r.id === "round-stem").status, "look");
});

test("an empty font has no parts and does not fail", () => {
  const result = analyseParts(font({}));
  assert.ok(result.every((entry) => entry.status === "missing"));
  assert.deepEqual(analyseHarmony(result), []);
  const blank = analyseParts(font({ n: glyph([]), o: glyph([]), H: glyph([]) }));
  assert.ok(blank.every((entry) => entry.status === "missing"));
});

test("part ids are unique and every part has its words", () => {
  assert.equal(new Set(PARTS.map((p) => p.id)).size, PARTS.length);
  assert.ok(PARTS.every((p) => p.words.length === 2 && p.why && p.letters.length));
});

test("the picture has the outline and the mark", () => {
  const svg = partPicture(glyph(nShape()), [50, 250, 130, 250]);
  assert.match(svg, /<path d="M50\.0 0\.0L/);
  assert.match(svg, /<line x1="50\.0" y1="-250\.0" x2="130\.0"/);
  assert.doesNotMatch(svg, /NaN|undefined/);
});

test("flattenPath follows curves and leaves open contours out", () => {
  const curve = [
    { x: 0, y: 0 },
    { x: 0, y: 100 },
    { x: 100, y: 100 },
    { x: 100, y: 0 },
  ];
  const path = {
    numContours: 2,
    contourInfo: [{ isClosed: true }, { isClosed: false }],
    *iterContourDecomposedSegments() {
      yield { points: curve };
      yield { points: [curve[3], curve[0]] };
    },
  };
  const contours = flattenPath(path);
  assert.equal(contours.length, 1);
  assert.equal(Math.round(Math.max(...contours[0].map(([, y]) => y))), 75);
});

test("readOutlines reads every source, and an all-capitals n as an N", async () => {
  const asked = [];
  const controller = {
    glyphMap: { N: [78, 110], o: [111] },
    unitsPerEm: 1000,
    defaultSourceIdentifier: "a",
    sources: {
      a: { name: "Light", location: { weight: 1 } },
      b: { name: "Bold", location: { weight: 9 } },
    },
    getSortedSourceIdentifiers: () => ["a", "b"],
    getGlyphInstance: async (name, location) => {
      asked.push(`${name}${location.weight}`);
      return { flattenedPath: { numContours: 0 }, xAdvance: 500 };
    },
  };
  const sources = await readOutlines(controller, ["n", "N", "o", "p"]);
  assert.deepEqual(
    sources.map((s) => [s.name, s.isDefault]),
    [
      ["Light", true],
      ["Bold", false],
    ]
  );
  assert.deepEqual(Object.keys(sources[0].chars).sort(), ["N", "o"]);
  assert.deepEqual(asked.sort(), ["N1", "N9", "o1", "o9"]);
});
