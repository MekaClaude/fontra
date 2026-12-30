import { translate } from "./texts.js";
// lab.js — compile feature code and shape text with it, off to the side.
//
// This uses the same compiler and the same shaper (HarfBuzz) as the editor,
// so what a lesson shows is what a real application would do. It works on a
// copy: nothing here changes the open font.
//
// A "font" here is { unitsPerEm, glyphMap, marks, loadGlyphs(names) }.

// On unless somebody turns them off, for horizontal text. The same list as in
// the Text panel (see hb-ot-shape.cc in HarfBuzz).
export const DEFAULT_ON = new Set(
  "abvm blwm calt ccmp clig curs dist kern liga locl mark mkmk rclt rlig rvrn".split(
    " "
  )
);

const NO_EMULATION = { curs: false, kern: false, mark: false, mkmk: false };

function makeCharacterMap(glyphMap) {
  const map = {};
  for (const [name, codePoints] of Object.entries(glyphMap)) {
    for (const codePoint of codePoints || []) map[codePoint] ??= name;
  }
  return map;
}

function makeGlyphOrder(glyphMap) {
  const names = Object.keys(glyphMap).filter((name) => name !== ".notdef");
  return [".notdef", ...names.sort()];
}

/** `core` is what Fontra gives a plug-in as `internals.core`. */
export function createLab(core) {
  const { ShaperController } = core.shaperController;
  const { getShaper } = core.shaper;

  /**
   * Compile code for a font. Resolves to { messages, shape, tags }; `shape` is
   * null when the code has an error.
   */
  async function compile(font, code) {
    const glyphOrder = makeGlyphOrder(font.glyphMap);
    const host = {
      fontController: {
        unitsPerEm: font.unitsPerEm,
        glyphMap: font.glyphMap,
        axes: { axes: [] },
        fontAxes: [],
        fontAxesSourceSpace: [],
        getFeatures: async () => ({ language: "fea", text: code }),
        getConditionalSubstitutions: async () => ({ featureTags: [], rules: [] }),
      },
      getGlyphClasses: async () => ({
        base: [],
        ligature: [],
        mark: font.marks,
        component: [],
      }),
    };
    const { fontData, messages, insertMarkers } =
      await ShaperController.prototype.buildShaperFont.call(host, [...glyphOrder]);
    if (!fontData) return { messages, shape: null, tags: [] };

    const characterMap = makeCharacterMap(font.glyphMap);
    const marks = new Set(font.marks);
    const shaper = getShaper({
      fontData,
      glyphOrder: [...glyphOrder],
      nominalGlyphFunc: (codePoint) => characterMap[codePoint],
      isGlyphMarkFunc: (name) => marks.has(name),
      insertMarkers,
      fallbackXAdvance: 500,
    });

    /** Shape text. `settings` is { tag: value }, 0 for off. */
    async function shape(text, settings = {}, language = null) {
      const codePoints = [...text].map((char) => char.codePointAt(0));
      const run = (glyphs) =>
        shaper.shape(codePoints, glyphs, {
          features: Object.entries(settings).map(([tag, value]) => [
            tag,
            Number(value),
          ]),
          emulatedFeatures: NO_EMULATION,
          direction: "ltr",
          // A language is only looked up inside a script.
          ...(language ? { language: language.padEnd(4), script: "latn" } : {}),
        }).glyphs;
      // Substitution first, to know which glyphs are needed; then for real,
      // with their widths.
      const names = new Set(run({}).map((glyph) => glyph.glyphname));
      const glyphs = await font.loadGlyphs([...names]);
      const nominal = codePoints.map((codePoint) => characterMap[codePoint]);
      return run(glyphs).map((glyph) => ({
        name: glyph.glyphname,
        cluster: glyph.cluster,
        xAdvance: glyph.xAdvance,
        xOffset: glyph.xOffset,
        yOffset: glyph.yOffset,
        swapped: !nominal.includes(glyph.glyphname) && glyph.glyphname !== ".notdef",
        drawing: glyphs[glyph.glyphname],
      }));
    }

    const tags = [
      ...new Set([
        ...Object.keys(shaper.getFeatureInfo("GSUB")),
        ...Object.keys(shaper.getFeatureInfo("GPOS")),
      ]),
    ];
    return { messages, shape, tags };
  }

  /**
   * Run an exercise's tests. Each test says which glyphs must come out for a
   * text, and for positioning also the advances and offsets.
   */
  async function check(font, code, tests) {
    const { messages, shape } = await compile(font, code);
    if (!shape) return { passed: false, messages, results: [] };
    const results = [];
    for (const test of tests) {
      const glyphs = await shape(test.text, test.on, test.language);
      const got = glyphs.map((glyph) => glyph.name);
      const passed =
        got.join(" ") === test.expect.join(" ") &&
        Object.entries(test.advances || {}).every(
          ([index, value]) => glyphs[index].xAdvance === value
        ) &&
        Object.entries(test.offsets || {}).every(
          ([index, [x, y]]) =>
            glyphs[index].xOffset === x && glyphs[index].yOffset === y
        );
      results.push({ test, got, glyphs, passed });
    }
    return { passed: results.every((result) => result.passed), messages, results };
  }

  return { compile, check };
}

/** The open font, in the shape the lab works with. Reads, never writes. */
export async function readOpenFont(editor, core) {
  const { fontController, sceneController } = editor;
  await fontController.ensureInitialized;
  const cache = {};
  const { mark } = await sceneController.shaperController.getGlyphClasses();
  const lines =
    fontController.sources?.[fontController.defaultSourceIdentifier]
      ?.lineMetricsHorizontalLayout || {};
  const upm = fontController.unitsPerEm || 1000;
  return {
    name: translate("My font"),
    unitsPerEm: upm,
    ascender: Math.max(lines.ascender?.value ?? 0, upm * 0.8),
    descender: Math.min(lines.descender?.value ?? 0, upm * -0.25),
    glyphMap: { ...fontController.glyphMap },
    marks: mark,
    async loadGlyphs(names) {
      const wanted = names.filter(
        (name) => !cache[name] && fontController.hasGlyph(name)
      );
      await Promise.all(
        wanted.map(async (name) => {
          const glyph = await fontController.getGlyphInstance(name, {});
          if (!glyph) return;
          const path = new core.glyphSvg.SVGPath2D();
          glyph.flattenedPath.drawToPath2d(path);
          cache[name] = {
            xAdvance: glyph.xAdvance,
            propagatedAnchors: [],
            d: path.getPath(),
            fill: true,
          };
        })
      );
      return cache;
    },
  };
}
