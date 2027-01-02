import {
  LiveSymmetry,
  findMirrorPartners,
  makeSymmetric,
  puckerBloat,
  repeat,
  thicken,
} from "@fontra/core/shape-effects.js";
import { getSmartShapes, makeShapeContours } from "@fontra/core/smart-shapes.js";
import { VarPackedPath } from "@fontra/core/var-path.js";
import { expect } from "chai";

const box = { xMin: 0, yMin: 0, xMax: 500, yMax: 700 };
const makePath = (shape) =>
  VarPackedPath.fromUnpackedContours(makeShapeContours(shape, box));
const reversed = (path) =>
  VarPackedPath.fromUnpackedContours(
    path.unpackedContours().map(({ points, isClosed }) => ({
      points: [...points].reverse(),
      isClosed,
    }))
  );

describe("shape-effects", () => {
  it("thickens stems and bars separately, in whatever direction it is drawn", () => {
    for (const change of [(path) => path, reversed]) {
      const path = change(makePath({ kind: "bowl", stem: 80, thin: 60 }));
      const bold = thicken(path, [0, 1], { stems: 40, bars: 20, keepHeight: false });
      expect(bold.pointTypes).to.deep.equal(path.pointTypes);
      expect(bold.getControlBoundsForContour(0)).to.deep.equal({
        xMin: -20,
        yMin: -10,
        xMax: 520,
        yMax: 710,
      });
      expect(bold.getControlBoundsForContour(1)).to.deep.equal({
        xMin: 100,
        yMin: 70,
        xMax: 400,
        yMax: 630,
      });
    }
  });

  it("keeps the height if asked, and can thin", () => {
    const path = makePath({ kind: "arch" });
    const bold = thicken(path, [0], { stems: 40, bars: 30 });
    expect(bold.getBounds()).to.include({ yMin: 0, yMax: 700 });
    const thin = thicken(path, [0], { stems: -30, bars: 0 });
    expect(thin.getBounds()).to.include({ xMin: 15, xMax: 485 });
    expect(thicken(path, [0], {})).to.deep.equal(path);
  });

  it("handles doubled points", () => {
    const path = VarPackedPath.fromUnpackedContours([
      {
        points: [
          { x: 0, y: 0 },
          { x: 0, y: 0 },
          { x: 100, y: 0 },
          { x: 100, y: 100 },
          { x: 0, y: 100 },
        ],
        isClosed: true,
      },
    ]);
    const bold = thicken(path, [0], { stems: 20, bars: 20, keepHeight: false });
    expect(bold.getBounds()).to.deep.equal({
      xMin: -10,
      yMin: -10,
      xMax: 110,
      yMax: 110,
    });
  });

  it("puckers and bloats", () => {
    const path = makePath({ kind: "polygon" });
    const bloated = puckerBloat(path, [0], 50);
    expect(bloated.numPoints).to.equal(12);
    expect(bloated.getPoint(0).x).to.be.above(0);
    expect(bloated.getPoint(1).y).to.be.below(0);
    expect(puckerBloat(path, [0], -50).getPoint(0).x).to.be.below(0);
    expect(puckerBloat(path, [0], 0)).to.deep.equal(path);
  });

  it("repeats, and keeps straight copies adjustable", () => {
    const path = makePath({ kind: "bowl" });
    const row = repeat(path, [0, 1], { copies: 3, dx: 600 });
    expect(row.numContours).to.equal(8);
    expect(row.getBounds().xMax).to.equal(2300);
    expect(getSmartShapes(row).every(({ isIntact }) => isIntact)).to.equal(true);
    const flower = repeat(path, [0], { copies: 5, angle: 60 });
    expect(flower.numContours).to.equal(7);
    expect(getSmartShapes(flower).length).to.equal(1);
    const smaller = repeat(path, [0], { copies: 1, scale: 50 });
    expect(smaller.getControlBoundsForContour(2).xMax).to.equal(375);
  });

  it("finds which points mirror each other", () => {
    const { points } = makePath({ kind: "bowl" }).getUnpackedContour(0);
    const center = { x: 250, y: 350 };
    const match = findMirrorPartners(points, "x", center);
    expect(match.distance).to.be.at.most(1);
    points.forEach((point, i) => {
      const partner = points[match.partners[i]];
      expect(partner.x).to.be.closeTo(500 - point.x, 1);
      expect(partner.y).to.be.closeTo(point.y, 1);
    });
    const triangle = makePath({ kind: "arch" }).getUnpackedContour(0).points;
    expect(findMirrorPartners(triangle, "x", center)?.distance ?? 99).to.be.above(10);
  });

  it("makes an uneven shape symmetric", () => {
    const path = makePath({ kind: "polygon", corners: 4, radius: 100 });
    path.setPointPosition(1, path.getPoint(1).x + 30, path.getPoint(1).y + 11);
    const { path: newPath, skipped } = makeSymmetric(path, [0], "x");
    expect(skipped).to.equal(0);
    const bounds = newPath.getControlBounds();
    const center = { x: (bounds.xMin + bounds.xMax) / 2, y: 0 };
    const { points } = newPath.getUnpackedContour(0);
    expect(findMirrorPartners(points, "x", center).distance).to.be.at.most(1);
  });

  it("says so if the sides are built differently", () => {
    const path = VarPackedPath.fromUnpackedContours([
      {
        points: [
          { x: 0, y: 0 },
          { x: 50, y: 0, type: "quad" },
          { x: 100, y: 50 },
          { x: 100, y: 75, type: "cubic" },
          { x: 100, y: 100 },
          { x: 50, y: 100, type: "cubic" },
          { x: 0, y: 50, type: "cubic" },
        ],
        isClosed: true,
      },
    ]);
    const { path: newPath, skipped } = makeSymmetric(path, [0], "x");
    expect(skipped).to.equal(1);
    expect(newPath).to.deep.equal(path);
  });

  describe("live symmetry", () => {
    const drag = (path, selected, axes, dx, dy) => {
      const symmetry = new LiveSymmetry(path, selected, axes);
      const delta = symmetry.constrainDelta({ x: dx, y: dy });
      const newPath = path.copy();
      for (const i of selected) {
        const { x, y } = path.getPoint(i);
        newPath.setPointPosition(i, x + delta.x, y + delta.y);
      }
      for (const [i, { x, y }] of symmetry.getMirroredPositions(newPath)) {
        newPath.setPointPosition(i, x, y);
      }
      return { newPath, symmetry };
    };

    it("moves the other side along", () => {
      const path = makePath({ kind: "polygon" }); // 0 and 1 are at the bottom
      const { newPath } = drag(path, [0], { x: true }, 20, 30);
      expect(newPath.getPoint(1)).to.deep.equal({ x: 480, y: 30 });
      expect(newPath.getPoint(2)).to.deep.equal({ x: 500, y: 700 });
      const both = drag(path, [0], { x: true, y: true }, 20, 30).newPath;
      expect(both.getPoint(2)).to.deep.equal({ x: 480, y: 670 });
      expect(both.getPoint(3)).to.deep.equal({ x: 20, y: 670 });
    });

    it("keeps a point on the axis", () => {
      const path = makePath({ kind: "polygon", corners: 4, radius: 100 });
      const top = [...path.iterPoints()].findIndex(
        ({ x, y }) => x === 250 && y === 700
      );
      const { newPath } = drag(path, [top], { x: true }, 20, 30);
      expect(newPath.getPoint(top)).to.include({ x: 250, y: 730 });
    });

    it("stays out of the way of an uneven or a whole shape", () => {
      const path = makePath({ kind: "arch" });
      expect(new LiveSymmetry(path, [0], { x: true }).isActive).to.equal(false);
      const square = makePath({ kind: "polygon" });
      expect(new LiveSymmetry(square, [0, 1, 2, 3], { x: true }).isActive).to.equal(
        false
      );
      expect(new LiveSymmetry(square, [0], {}).isActive).to.equal(false);
    });
  });
});
