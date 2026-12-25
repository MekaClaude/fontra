import assert from "node:assert/strict";
import { test } from "node:test";

import { VariableGlyphController } from "@fontra/core/glyph-controller.js";
import { checkLetter, checkPart } from "../font-check.js";
import { addPractice, removePractice } from "../font-edit.js";
import { createLab, gapBetween } from "../lab.js";
import { AXES, LETTERS, letterGlyph, settingsOf, strokeGlyph } from "../stroke.js";
import { core } from "./core.mjs";

const lab = createLab(core);
const { VariableGlyph } = core.varGlyph;
const make = (glyph) => VariableGlyph.fromObject(glyph);

test("each axis does what its number says", () => {
  const points = (settings) => [...lab.strokePath(settings).iterPoints()];
  const near = (a, b) => assert.ok(Math.abs(a - b) <= 1.5, `${a} is not ${b}`);
  const thick = points({ weight_left: 70 });
  near(thick[15].x - thick[0].x, 70);
  near(points({ height_right: 150 })[6].y, 150);
  near(points({ stem_left: 420 })[17].y, 670);
  // The bottom of the stroke is at 0, so its half width is the distance to it.
  const slanted = 250 * Math.tan(Math.PI / 6);
  near(slanted - points({ width_left: 100 })[0].x, 100);
});

test("the strokes of the letters meet, light and heavy", () => {
  const joins = [
    [LETTERS.o, [0, "left"], [1, "right"]],
    [LETTERS.o, [0, "right"], [1, "left"]],
    [LETTERS.a, [0, "left"], [1, "right"]],
    [LETTERS.n, [1, "left"], [2, "left"]],
  ];
  for (const heavy of [0, 0.5, 1]) {
    for (const [letter, a, b] of joins) {
      assert.ok(gapBetween(lab, letter, a, b, heavy) <= 2, `${a} ${b} at ${heavy}`);
    }
  }
});

test("letters only use values inside the range of the axes", () => {
  for (const [name, letter] of Object.entries(LETTERS)) {
    for (const placed of letter.strokes.filter((s) => !s.bar)) {
      for (const heavy of [0, 1]) {
        const settings = settingsOf(placed, heavy);
        for (const axis of AXES) {
          const value = settings[axis.name];
          assert.ok(
            value >= axis.minValue && value <= axis.maxValue,
            `${name} ${axis.name}`
          );
        }
      }
    }
  }
});

test("Fontra's glyph code draws the same letter from the glyphs we add", async () => {
  for (const scale of [1, 2]) {
    const glyphs = { stroke: make(strokeGlyph("stroke", { scale })) };
    const controllers = {};
    const getGlyph = async (name) => controllers[name];
    const font = { fontAxesSourceSpace: [], sources: {}, getGlyph };
    const control = (glyph) =>
      (controllers[glyph.name] = new VariableGlyphController(glyph, font));
    control(glyphs.stroke);
    for (const [name, letter] of Object.entries(LETTERS)) {
      const glyph = control(make(letterGlyph(name, letter, "stroke", { scale })));
      const instance = await glyph.instantiateController({});
      assert.ok(!instance.errors?.length, name);
      const drawn = [...instance.componentsPath.iterPoints()];
      const expected = letter.strokes
        .filter((placed) => !placed.bar)
        .flatMap((placed) => [...lab.placedPath(placed).iterPoints()]);
      assert.equal(drawn.length, expected.length, name);
      drawn.forEach((point, i) => {
        assert.ok(
          Math.hypot(point.x / scale - expected[i].x, point.y / scale - expected[i].y) <
            2.5,
          `${name} at scale ${scale}, point ${i}`
        );
      });
    }
  }
});

test("our own glyphs pass the font check", () => {
  const part = make(strokeGlyph("stroke"));
  assert.deepEqual(checkPart(part), []);
  for (const [name, letter] of Object.entries(LETTERS)) {
    const glyph = make(letterGlyph(name, letter, "stroke"));
    assert.deepEqual(checkLetter(glyph, { stroke: part }), [], name);
  }
});

test("the font check finds what goes wrong most often", () => {
  const texts = (remarks) => remarks.map(({ text }) => text).join(" | ");
  const part = make(strokeGlyph("stroke"));

  const idle = part.copy();
  idle.sources = idle.sources.filter((source) => source.name !== "stem_left");
  assert.match(texts(checkPart(idle)), /No source for stem_left yet/);

  const extra = part.copy();
  extra.layers.stem_left.glyph.path.insertPoint(0, 1, { x: 0, y: 0 });
  assert.match(texts(checkPart(extra)), /do not have the same points.*stem_left/);

  const letter = make(letterGlyph("o", LETTERS.o, "stroke"));
  assert.match(texts(checkLetter(letter, { stroke: null })), /not in the font/);
  const [first, second] = letter.layers.default.glyph.components;
  first.location = { weight_left: 140, gone: 5, wght: 3 };
  second.location = {};
  const remarks = texts(checkLetter(letter, { stroke: part }, ["wght"]));
  assert.match(remarks, /weight_left is set to 140.*from 10 to 100/);
  assert.match(remarks, /sets gone/);
  assert.doesNotMatch(remarks, /wght/);
  assert.match(remarks, /default values/);
});

function fakeFont(existing = {}) {
  const glyphs = { ...existing };
  return {
    glyphs,
    unitsPerEm: 1000,
    defaultSourceIdentifier: "m1",
    ensureInitialized: Promise.resolve(),
    hasGlyph: (name) => name in glyphs,
    getGlyph: async (name) => ({ glyph: glyphs[name] }),
    newGlyph: async (name, codePoint, glyph) => {
      assert.ok(!(name in glyphs));
      assert.equal(codePoint, null);
      glyphs[name] = make(glyph);
    },
    deleteGlyph: async (name) => delete glyphs[name],
    findGlyphsThatUseGlyph: async (name) =>
      Object.values(glyphs)
        .filter((glyph) =>
          Object.values(glyph.layers).some((layer) =>
            layer.glyph.components.some((component) => component.name === name)
          )
        )
        .map((glyph) => glyph.name),
  };
}

test("practice glyphs are added next to the font's own, and taken out again", async () => {
  const own = make(letterGlyph("o", LETTERS.o, "other"));
  const font = fakeFont({ o: own });
  const { added, records } = await addPractice(font, { name: "o", letter: LETTERS.o });
  assert.deepEqual(added, ["_vc.stroke", "_vc.o"]);
  const again = await addPractice(font, { name: "o", letter: LETTERS.o });
  assert.deepEqual(again.existing, ["_vc.stroke", "_vc.o"]);
  assert.deepEqual(await removePractice(font, records), {
    removed: ["_vc.o", "_vc.stroke"],
    kept: [],
  });
  assert.deepEqual(font.glyphs, { o: own });
});

test("undo keeps a practice glyph that was changed or used", async () => {
  const font = fakeFont();
  const { records } = await addPractice(font, { name: "n", letter: LETTERS.n });
  font.glyphs["_vc.n"].layers.m1.glyph.xAdvance = 999;
  assert.deepEqual(await removePractice(font, records), {
    removed: [],
    kept: ["_vc.n", "_vc.stroke"],
  });
});
