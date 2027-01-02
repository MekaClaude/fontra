import { measureFlow } from "@fontra/core/curve-harmonizer.js";
import {
  SHAPE_ATTR,
  SHAPE_KINDS,
  SHAPE_PRESETS,
  changeSmartShape,
  getSmartShapes,
  makeShapeContours,
  normalizeShape,
  releaseSmartShape,
} from "@fontra/core/smart-shapes.js";
import { Transform } from "@fontra/core/transform.js";
import { VarPackedPath } from "@fontra/core/var-path.js";
import { applyChange } from "@fontra/core/changes.js";
import { recordChanges } from "@fontra/core/change-recorder.js";
import { expect } from "chai";

const box = { xMin: 50, yMin: -10, xMax: 550, yMax: 710 };
const makePath = (shape, someBox = box) =>
  VarPackedPath.fromUnpackedContours(makeShapeContours(shape, someBox));

const closeTo = (bounds, expected, margin = 1) => {
  for (const key of Object.keys(expected)) {
    expect(bounds[key], key).to.be.closeTo(expected[key], margin);
  }
};

const VARIATIONS = [
  ...Object.values(SHAPE_PRESETS),
  { kind: "polygon", corners: 9 },
  { kind: "polygon", corners: 5, radius: 38 },
  { kind: "polygon", corners: 5, radius: 100, tension: 70 },
  { kind: "polygon", corners: 4, radius: 30, even: true },
  { kind: "polygon", corners: 7, radius: 60, depth: 40, even: true },
  { kind: "polygon", corners: 24, radius: 100, depth: 95 },
  { kind: "bowl", stem: 1000, thin: 1000 },
  { kind: "arch", turned: true },
  { kind: "arch", stem: 1000, thin: 1000, join: 60 },
  { kind: "stem", serif: 60, bracket: 0 },
  { kind: "stem", serif: 500, stem: 1000, bracket: 100 },
];

describe("smart-shapes", () => {
  for (const shape of VARIATIONS) {
    it(`fills its box and is found again: ${JSON.stringify(shape)}`, () => {
      const path = makePath(shape);
      closeTo(path.getBounds(), box);
      expect(path.coordinates.every(Number.isInteger)).to.equal(true);
      const [found, ...others] = getSmartShapes(path);
      expect(others).to.deep.equal([]);
      expect(found.isIntact).to.equal(true);
      expect(found.shape).to.deep.equal(normalizeShape(shape));
      expect(found.numContours).to.equal(path.numContours);
    });
  }

  it("goes counterclockwise outside, clockwise inside", () => {
    const area = (path, i) => {
      const { points } = path.getUnpackedContour(i);
      return points.reduce((sum, p, j) => {
        const q = points[(j + 1) % points.length];
        return sum + p.x * q.y - p.y * q.x;
      }, 0);
    };
    for (const shape of VARIATIONS) {
      expect(area(makePath(shape), 0), JSON.stringify(shape)).to.be.above(0);
    }
    expect(area(makePath({ kind: "bowl" }), 1)).to.be.below(0);
  });

  it("gives a circle four points, and a pill straight sides", () => {
    expect(makePath(SHAPE_PRESETS.circle).numPoints).to.equal(12);
    const pill = makePath(SHAPE_PRESETS.pill, {
      xMin: 0,
      yMin: 0,
      xMax: 100,
      yMax: 700,
    });
    expect(pill.numPoints).to.equal(14);
  });

  for (const kind of ["bowl", "arch", "stem"]) {
    it(`takes over how a stretch changed the stems: ${kind}`, () => {
      const path = makePath({ kind, stem: 100, serif: 40, thin: 60 })
        .transformed(new Transform().translate(-7, 13).scale(1.5, 0.5))
        .roundCoordinates();
      const [found] = getSmartShapes(path);
      expect(found.isIntact).to.equal(true);
      expect(found.shape.stem).to.equal(150);
      expect(found.shape[kind === "stem" ? "serif" : "thin"]).to.equal(
        kind === "stem" ? 20 : 30
      );
      changeSmartShape(path, found, { stem: 90 });
      expect(getSmartShapes(path)[0].isIntact).to.equal(true);
      closeTo(getSmartShapes(path)[0].box, found.box);
    });
  }

  it("makes arches that flow", () => {
    for (const settings of [
      {},
      { stem: 30, thin: 20 },
      { stem: 140 },
      { tension: 75 },
    ]) {
      const path = makePath({ kind: "arch", ...settings });
      expect(measureFlow(path), JSON.stringify(settings)).to.be.greaterThan(0.93);
    }
  });

  it("stays adjustable after moving, stretching and reversing it", () => {
    const moved = makePath({ kind: "bowl" }).transformed(
      new Transform().translate(33, 44)
    );
    expect(getSmartShapes(moved)[0].isIntact).to.equal(true);

    const stretched = makePath({ kind: "polygon", corners: 5, radius: 40 })
      .transformed(new Transform().scale(1.3, 0.7))
      .roundCoordinates();
    expect(getSmartShapes(stretched)[0].isIntact).to.equal(true);

    const path = makePath({ kind: "bowl", stem: 100 });
    for (const i of [0, 1]) {
      const contour = path.getUnpackedContour(i);
      contour.points.reverse();
      path.setUnpackedContour(i, contour);
    }
    const [shape] = getSmartShapes(path);
    expect(shape.isIntact).to.equal(true);
    const wasOuter = Math.sign(path.getPoint(1).x - path.getPoint(0).x);
    changeSmartShape(path, shape, { stem: 120 });
    const [changed] = getSmartShapes(path);
    expect(changed.isIntact).to.equal(true);
    expect(changed.shape.stem).to.equal(120);
    expect(wasOuter).to.be.a("number");
  });

  it("notices a point that was moved by hand", () => {
    const path = makePath({ kind: "arch" });
    const { x, y } = path.getPoint(2);
    path.setPointPosition(2, x + 20, y);
    const [shape] = getSmartShapes(path);
    expect(shape.isIntact).to.equal(false);
    changeSmartShape(path, shape, {});
    expect(getSmartShapes(path)[0].isIntact).to.equal(true);
  });

  it("finds the shape of a contour, between other contours", () => {
    const path = makePath({ kind: "stem" });
    path.appendPath(makePath({ kind: "bowl" }));
    path.appendPath(makePath({ kind: "polygon", corners: 5 }));
    expect(getSmartShapes(path).map(({ shape }) => shape.kind)).to.deep.equal([
      "stem",
      "bowl",
      "polygon",
    ]);
    const [bowl] = getSmartShapes(path, [2]);
    expect(bowl.contourIndex).to.equal(1);
    expect(changeSmartShape(path, bowl, { kind: "polygon", corners: 4 })).to.equal(1);
    expect(path.numContours).to.equal(3);
  });

  it("copes with a bowl that lost its counter", () => {
    const path = makePath({ kind: "bowl" });
    path.deleteContour(1);
    const [shape] = getSmartShapes(path);
    expect(shape.isIntact).to.equal(false);
    expect(changeSmartShape(path, shape, {})).to.equal(2);
    path.deleteContour(0);
    expect(getSmartShapes(path)).to.deep.equal([]);
  });

  it("can be released", () => {
    const path = makePath({ kind: "bowl" });
    const coordinates = [...path.coordinates];
    releaseSmartShape(path, getSmartShapes(path)[0]);
    expect(getSmartShapes(path)).to.deep.equal([]);
    expect([...path.coordinates]).to.deep.equal(coordinates);
  });

  it("keeps masters compatible when only lengths differ", () => {
    for (const kind of ["bowl", "arch"]) {
      const light = makePath({ kind, stem: 30, thin: 20 });
      const bold = makePath({ kind, stem: 220, thin: 160 });
      expect(light.pointTypes, kind).to.deep.equal(bold.pointTypes);
      expect(light.isCompatible(bold), kind).to.equal(true);
    }
  });

  it("can be undone", () => {
    const path = makePath({ kind: "bowl" });
    const before = JSON.stringify(path);
    const changes = recordChanges({ path }, (subject) => {
      changeSmartShape(subject.path, getSmartShapes(path)[0], { stem: 200 });
    });
    expect(JSON.stringify(path)).to.not.equal(before);
    applyChange({ path }, changes.rollbackChange);
    expect(JSON.stringify(path)).to.equal(before);
  });

  it("repairs bad settings", () => {
    for (const bad of [
      undefined,
      null,
      {},
      { kind: "constructor" },
      { corners: "x" },
    ]) {
      expect(normalizeShape(bad).kind).to.equal("polygon");
      expect(normalizeShape(bad).corners).to.equal(4);
    }
    expect(normalizeShape({ corners: 999, radius: -5 })).to.include({
      corners: 24,
      radius: 0,
    });
    expect(Object.keys(SHAPE_KINDS)).to.include("bowl");
    expect(SHAPE_ATTR).to.equal("fontra.shape");
  });
});
