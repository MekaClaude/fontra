import { assert } from "chai";
import {
  checkGlyphCompatibility,
  matchContourOrder,
  matchStartPoints,
} from "../src/compatibility.js";
import { VarPackedPath } from "../src/var-path.js";

function makePath(contours) {
  return VarPackedPath.fromUnpackedContours(
    contours.map(({ points, isClosed = true }) => ({
      isClosed,
      points: points.map(([x, y, type]) => ({ x, y, type })),
    }))
  );
}

function squarePath(size = 100, startIndex = 0) {
  const points = [
    [0, 0],
    [size, 0],
    [size, size],
    [0, size],
  ];
  const rotated = [...points.slice(startIndex), ...points.slice(0, startIndex)];
  return makePath([{ points: rotated }]);
}

function makeGlyph(layers) {
  return {
    sources: Object.keys(layers).map((layerName) => ({
      layerName,
      name: layerName,
    })),
    layers: Object.fromEntries(
      Object.entries(layers).map(([layerName, glyph]) => [layerName, { glyph }])
    ),
  };
}

function staticGlyph(path, components = [], anchors = []) {
  return { path, components, anchors, xAdvance: 100 };
}

describe("compatibility", () => {
  it("accepts structurally identical layers", () => {
    const glyph = makeGlyph({
      regular: staticGlyph(squarePath(100)),
      bold: staticGlyph(squarePath(200)),
    });
    const report = checkGlyphCompatibility(glyph);
    assert.isTrue(report.compatible);
    assert.deepEqual(report.issues, []);
  });

  it("detects contour point count mismatches", () => {
    const triangle = makePath([
      {
        points: [
          [0, 0],
          [100, 0],
          [50, 100],
        ],
      },
    ]);
    const glyph = makeGlyph({
      regular: staticGlyph(squarePath(100)),
      bold: staticGlyph(triangle),
    });
    const report = checkGlyphCompatibility(glyph);
    assert.isFalse(report.compatible);
    assert.isTrue(report.issues.some((issue) => issue.kind === "point-count"));
  });

  it("detects and matches start points", () => {
    const glyph = makeGlyph({
      regular: staticGlyph(squarePath(100, 0)),
      bold: staticGlyph(squarePath(200, 2)),
    });
    const report = checkGlyphCompatibility(glyph);
    assert.isFalse(report.compatible);
    assert.isTrue(report.issues.some((issue) => issue.kind === "start-point"));
    const result = matchStartPoints(glyph);
    assert.deepEqual(result.changedLayers, ["bold"]);
    assert.isTrue(checkGlyphCompatibility(glyph).compatible);
  });

  it("detects and matches contour order", () => {
    const contourA = [
      [0, 0],
      [100, 0],
      [50, 100],
    ];
    const contourB = [
      [300, 0],
      [400, 0],
      [400, 100],
      [300, 100],
    ];
    const refPath = makePath([{ points: contourB }, { points: contourA }]);
    const targetPath = makePath([{ points: contourA }, { points: contourB }]);
    const glyph = makeGlyph({
      regular: staticGlyph(refPath),
      bold: staticGlyph(targetPath),
    });
    const report = checkGlyphCompatibility(glyph, { referenceLayerName: "regular" });
    assert.isFalse(report.compatible);
    assert.isTrue(report.issues.some((issue) => issue.kind === "contour-order"));
    const result = matchContourOrder(glyph, { referenceLayerName: "regular" });
    assert.deepEqual(result.changedLayers, ["bold"]);
    assert.isTrue(
      checkGlyphCompatibility(glyph, { referenceLayerName: "regular" }).compatible
    );
  });

  it("detects component and anchor mismatches", () => {
    const glyph = makeGlyph({
      regular: staticGlyph(squarePath(100), [], [{ name: "top", x: 0, y: 0 }]),
      bold: staticGlyph(squarePath(200), [{ name: "o", transformation: {} }], []),
    });
    const report = checkGlyphCompatibility(glyph);
    assert.isFalse(report.compatible);
    const kinds = report.issues.map((issue) => issue.kind);
    assert.include(kinds, "components");
    assert.include(kinds, "anchors");
  });
});
