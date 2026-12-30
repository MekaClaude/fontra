import assert from "node:assert/strict";
import { test } from "node:test";

import {
  canPlaceImages,
  defaultLayerName,
  placeLetters,
  undoPlacing,
} from "../font-edit.js";

const clone = (value) => JSON.parse(JSON.stringify(value));
const drawing = (more = {}) => ({
  xAdvance: 500,
  path: { pointTypes: [0, 0, 0] },
  components: [],
  ...more,
});
const single = (glyph) => ({
  sources: [{ layerName: "main", locationBase: "regular", location: {} }],
  layers: { main: { glyph } },
});

const core = {
  transform: {
    getDecomposedIdentity: () => ({
      translateX: 0,
      translateY: 0,
      scaleX: 1,
      scaleY: 1,
      rotation: 0,
    }),
  },
  glyphData: { getSuggestedGlyphName: (codePoint) => String.fromCodePoint(codePoint) },
  varGlyph: {
    StaticGlyph: {
      fromObject: (object) => ({ path: { pointTypes: [] }, components: [], ...object }),
    },
  },
};

/** The small part of the editor that font-edit.js uses. */
function makeEditor(glyphs, locked = []) {
  const images = {};
  const fontController = {
    unitsPerEm: 1000,
    defaultSourceIdentifier: "regular",
    glyphs,
    images,
    get characterMap() {
      return Object.fromEntries(
        Object.keys(glyphs).map((name) => [name.codePointAt(0), name])
      );
    },
    hasGlyph: (name) => name in glyphs,
    getGlyph: async (name) => ({ glyph: glyphs[name] }),
    getGlyphInstance: async () => ({ leftMargin: 33 }),
    putBackgroundImageData: async (id, data) => (images[id] = data),
    makeVariableGlyphFromSingleStaticGlyph: (name, glyph) => single(glyph),
    newGlyph: async (name, codePoint, glyph) => (glyphs[name] = glyph),
    deleteGlyph: async (name) => delete glyphs[name],
  };
  const sceneController = {
    editNamedGlyphAndRecordChanges: async (name, edit) => {
      if (!locked.includes(name)) assert.equal(typeof edit(glyphs[name]), "string");
    },
  };
  return { fontController, sceneController };
}

const item = (char) => ({
  char,
  make: (left) => ({
    dataURL: `data:${char}`,
    scale: 2,
    translateX: left,
    translateY: -7,
    inkWidth: 300.4,
  }),
});

test("pictures go behind letters, and outlines stay as they are", async () => {
  const old = { identifier: "old", transformation: {}, opacity: 1 };
  const glyphs = { a: single(drawing()), b: single(drawing({ backgroundImage: old })) };
  const before = clone(glyphs);
  const editor = makeEditor(glyphs);
  const { placed, failed, records } = await placeLetters(
    editor,
    core,
    ["a", "b", "c"].map(item)
  );
  assert.deepEqual([placed, failed], [["a", "b", "c"], []]);

  const a = glyphs.a.layers.main.glyph;
  assert.equal(
    a.backgroundImage.transformation.translateX,
    33,
    "at the edge of the outline"
  );
  assert.equal(a.backgroundImage.transformation.scaleY, 2);
  assert.equal(editor.fontController.images[a.backgroundImage.identifier], "data:a");
  assert.deepEqual(
    { ...a, backgroundImage: undefined },
    { ...drawing(), backgroundImage: undefined }
  );
  assert.equal(glyphs.c.layers.main.glyph.xAdvance, 400);

  assert.deepEqual(await undoPlacing(editor, records), { kept: [] });
  assert.deepEqual(clone(glyphs), before);
});

test("undo keeps what has been worked on since", async () => {
  const editor = makeEditor({ a: single(drawing()) });
  const { glyphs } = editor.fontController;
  const { records } = await placeLetters(editor, core, ["a", "b"].map(item));
  glyphs.a.layers.main.glyph.backgroundImage = { identifier: "another" };
  glyphs.b.layers.main.glyph.path = { pointTypes: [0] };
  assert.deepEqual(await undoPlacing(editor, records), { kept: ["b", "a"] });
  assert.equal(glyphs.a.layers.main.glyph.backgroundImage.identifier, "another");
  assert.ok(glyphs.b);
});

test("a locked glyph is reported", async () => {
  const editor = makeEditor({ a: single(drawing()) }, ["a"]);
  const { placed, failed, records } = await placeLetters(editor, core, [item("a")]);
  assert.deepEqual([placed, failed, records], [[], ["a"], []]);
});

test("a lowercase letter does not go behind the glyph of its capital", async () => {
  const editor = makeEditor({ A: single(drawing()) });
  Object.defineProperty(editor.fontController, "characterMap", {
    value: { 65: "A", 97: "A" },
  });
  const { placed, shared } = await placeLetters(editor, core, ["a", "A"].map(item));
  assert.deepEqual([placed, shared], [["A"], ["a"]]);
});

test("the default source is found", () => {
  const layers = { bold: {}, light: {}, off: {} };
  const source = (layerName, more) => ({ layerName, location: { wght: 1 }, ...more });
  const glyph = (...sources) => ({ sources, layers });
  assert.equal(
    defaultLayerName(
      glyph(source("bold"), source("light", { locationBase: "x" })),
      "x"
    ),
    "light"
  );
  assert.equal(
    defaultLayerName(glyph(source("bold"), source("light", { location: {} })), "x"),
    "light"
  );
  assert.equal(
    defaultLayerName(glyph(source("off", { inactive: true }), source("bold")), "x"),
    "bold"
  );
});

test("fonts that cannot hold a picture", () => {
  const features = { "background-image": true };
  assert.equal(canPlaceImages({ readOnly: false, backendInfo: { features } }), true);
  assert.equal(canPlaceImages({ readOnly: true, backendInfo: { features } }), false);
  assert.equal(
    canPlaceImages({ readOnly: false, backendInfo: { features: {} } }),
    false
  );
});
