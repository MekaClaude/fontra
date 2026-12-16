import { VarPackedPath } from "@fontra/core/var-path.js";
import { expect } from "chai";
import {
  buildKerningProofString,
  DEFAULT_WATERFALL_SIZES,
  makePositionedLineSvg,
  makeProofSheetHtml,
  parseWaterfallSizes,
} from "../src/proofing.js";

function makeSquarePath(size = 100) {
  return VarPackedPath.fromUnpackedContours([
    {
      isClosed: true,
      points: [
        { x: 0, y: 0 },
        { x: size, y: 0 },
        { x: size, y: size },
        { x: 0, y: size },
      ],
    },
  ]);
}

const metrics = { unitsPerEm: 1000, ascender: 800, descender: -200 };

function makePositionedLine() {
  return {
    bounds: { xMin: 0, yMin: 0, xMax: 500, yMax: 700 },
    glyphs: [
      {
        x: 10,
        y: 20,
        glyph: { flattenedPath: makeSquarePath() },
      },
    ],
  };
}

describe("parseWaterfallSizes", () => {
  it("parses sizes, sorted from large to small", () => {
    expect(parseWaterfallSizes("36 72 48")).to.deep.equal([72, 48, 36]);
  });

  it("accepts commas, semicolons and spaces", () => {
    expect(parseWaterfallSizes("24,12;8 16")).to.deep.equal([24, 16, 12, 8]);
  });

  it("drops invalid sizes and duplicates", () => {
    expect(parseWaterfallSizes("abc 0 -5 24 24 999")).to.deep.equal([24]);
  });

  it("falls back to the default sizes for empty input", () => {
    expect(parseWaterfallSizes("")).to.deep.equal(DEFAULT_WATERFALL_SIZES);
  });
});

describe("buildKerningProofString", () => {
  function makeKerningController() {
    return {
      kernData: {
        groupsSide1: { Left: ["A"] },
        groupsSide2: { Right: ["V"] },
        values: {
          "@Left": { "@Right": [-100] },
          "A": { V: [-80] },
          "T": { o: [-60] },
          "B": { C: [0] },
        },
      },
    };
  }
  const glyphMap = {
    A: [65],
    V: [86],
    T: [84],
    o: [111],
    B: [66],
    C: [67],
  };

  it("resolves groups to characters and skips zero pairs", () => {
    expect(buildKerningProofString(makeKerningController(), glyphMap)).to.equal(
      "AV To"
    );
  });

  it("deduplicates chunks and honors maxPairs", () => {
    expect(buildKerningProofString(makeKerningController(), glyphMap, 1)).to.equal(
      "AV"
    );
  });

  it("returns an empty string when no pair can be resolved", () => {
    expect(buildKerningProofString({ kernData: {} }, {})).to.equal("");
  });
});

describe("makePositionedLineSvg", () => {
  it("builds an svg with the line's bounds and glyph offsets", () => {
    const svgString = makePositionedLineSvg(makePositionedLine(), metrics, 12, "HOH");
    expect(svgString).to.include("<svg");
    expect(svgString).to.include('viewBox="0 0 500 1000"');
    expect(svgString).to.include("translate(10 20)");
    expect(svgString).to.include('<path d="M');
  });

  it("returns an empty string for a line without shapes", () => {
    expect(
      makePositionedLineSvg({ bounds: null, glyphs: [] }, metrics, 12, "")
    ).to.equal("");
  });

  it("normalizes each line by its origin", () => {
    const lineAt = (y) => ({
      origin: { x: 0, y },
      bounds: { xMin: 0, yMin: y, xMax: 500, yMax: y + 700 },
      glyphs: [
        {
          x: 10,
          y: y + 20,
          glyph: { flattenedPath: makeSquarePath() },
        },
      ],
    });
    const first = makePositionedLineSvg(lineAt(0), metrics, 12, "");
    const second = makePositionedLineSvg(lineAt(-1400), metrics, 12, "");
    // The absolute line offset must not change the box or the drawn position.
    expect(second).to.equal(first);
    expect(second).to.include("translate(10 20)");
  });
});

describe("makeProofSheetHtml", () => {
  const labels = {
    sheetTitle: "Proof sheet",
    print: "Print",
    waterfall: "Waterfall",
    spacing: "Spacing",
    kerning: "Kerning",
  };

  it("contains the font name, text and a print button", () => {
    const htmlString = makeProofSheetHtml({
      familyName: "Test Family",
      text: "Hamburgefonts",
      metrics,
      waterfall: [{ sizePt: 12, positionedLines: [makePositionedLine()] }],
      spacingSamples: [],
      kerningSamples: [],
      labels,
    });
    expect(htmlString).to.include("<!doctype html>");
    expect(htmlString).to.include("Test Family");
    expect(htmlString).to.include("Hamburgefonts");
    expect(htmlString).to.include("window.print()");
    expect(htmlString).to.include("12 pt");
  });

  it("escapes the font name and text", () => {
    const htmlString = makeProofSheetHtml({
      familyName: 'Bad <Font> & "Co"',
      text: "<script>",
      metrics,
      waterfall: [],
      spacingSamples: [],
      kerningSamples: [],
      labels,
    });
    expect(htmlString).to.include("Bad &lt;Font&gt; &amp; &quot;Co&quot;");
    expect(htmlString).to.include("&lt;script&gt;");
    expect(htmlString).not.to.include("<script>");
  });
});
