import { expect } from "chai";

import { isGlyphInView } from "../src/scene-culling.js";

const viewBox = { xMin: 0, yMin: 0, xMax: 1000, yMax: 1000 };
const glyph = {
  xAdvance: 500,
  controlBounds: { xMin: 20, yMin: -100, xMax: 480, yMax: 700 },
};

describe("isGlyphInView tests", () => {
  const testData = [
    [{ x: 0, y: 0, glyph }, true],
    [{ x: -590, y: 0, glyph }, true], // within the margin
    [{ x: -610, y: 0, glyph }, false],
    [{ x: 1090, y: 0, glyph }, true],
    [{ x: 1110, y: 0, glyph }, false],
    [{ x: 0, y: 1210, glyph }, false],
    [{ x: 0, y: -790, glyph }, true],
    [{ x: 0, y: -810, glyph }, false],
    [{ x: 0, y: 0, glyph: { xAdvance: 200, controlBounds: undefined } }, true],
    [{ x: 5000, y: 0, glyph: { ...glyph, backgroundImage: {} } }, true],
  ];
  for (const [positionedGlyph, expected] of testData) {
    const { x, y } = positionedGlyph;
    it(`glyph at ${x}, ${y}: ${expected}`, () => {
      expect(isGlyphInView(positionedGlyph, viewBox, 100)).to.equal(expected);
    });
  }
});
