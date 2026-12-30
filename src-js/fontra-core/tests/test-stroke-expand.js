import {
  STROKE_ATTR,
  convertStrokesToShapes,
  expandContours,
  getContourStroke,
  getStrokedContourIndices,
  setContourStroke,
  strokeOutlinePath,
} from "@fontra/core/stroke-expand.js";
import { applyChange } from "@fontra/core/changes.js";
import { recordChanges } from "@fontra/core/change-recorder.js";
import { VarPackedPath } from "@fontra/core/var-path.js";
import { Bezier } from "bezier-js";
import { expect } from "chai";
import { getTestData } from "./test-support.js";

const line = (...coords) => ({
  isClosed: false,
  points: coords.map(([x, y]) => ({ x, y })),
});
const c = (x, y) => ({ x, y, type: "cubic" });
const stroke = (weight, cap = "butt", join = "miter") => ({ weight, cap, join });
const xy = (contour) => contour.points.map(({ x, y }) => [x, y]);
const types = (contour) => contour.points.map(({ type }) => type ?? "on").join();
const sorted = (coords) => coords.map(String).sort();

function area(contour) {
  const path = VarPackedPath.fromUnpackedContours([contour]);
  let sum = 0;
  for (const { points } of path.iterContourDecomposedSegments(0)) {
    const lut = points.length > 2 ? new Bezier(points).getLUT(200) : points;
    for (let i = 1; i < lut.length; i++) {
      sum += lut[i - 1].x * lut[i].y - lut[i].x * lut[i - 1].y;
    }
  }
  return sum / 2;
}

const arch = {
  isClosed: false,
  points: [
    { x: 0, y: 0 },
    { x: 0, y: 300, smooth: true },
    c(0, 410),
    c(90, 500),
    { x: 200, y: 500, smooth: true },
    c(310, 500),
    c(400, 410),
    { x: 400, y: 300, smooth: true },
    { x: 400, y: 0 },
  ],
};

describe("stroke-expand", () => {
  it("straight line becomes a counter-clockwise rectangle", () => {
    const [[contour]] = expandContours([line([0, 0], [0, 700])], [stroke(80)]);
    expect(sorted(xy(contour))).to.deep.equal(
      sorted([
        [-40, 0],
        [40, 0],
        [40, 700],
        [-40, 700],
      ])
    );
    expect(contour.isClosed).to.equal(true);
    expect(area(contour)).to.equal(80 * 700);
  });

  it("square and round caps", () => {
    const [[square]] = expandContours([line([0, 0], [0, 700])], [stroke(80, "square")]);
    expect(area(square)).to.equal(80 * 780);
    const [[round]] = expandContours([line([0, 0], [0, 700])], [stroke(80, "round")]);
    expect(area(round)).to.be.closeTo(80 * 700 + Math.PI * 1600, 30);
    expect(round.points.length).to.equal(14);
  });

  it("L corner: miter gives exactly six points", () => {
    const [[contour]] = expandContours(
      [line([0, 700], [0, 0], [400, 0])],
      [stroke(80)]
    );
    expect(sorted(xy(contour))).to.deep.equal(
      sorted([
        [-40, 700],
        [40, 700],
        [40, 40],
        [400, 40],
        [400, -40],
        [-40, -40],
      ])
    );
  });

  it("L corner: bevel and round joins", () => {
    const l = line([0, 700], [0, 0], [400, 0]);
    const [[bevel]] = expandContours([l], [stroke(80, "butt", "bevel")]);
    expect(bevel.points.length).to.equal(7);
    const [[round]] = expandContours([l], [stroke(80, "butt", "round")]);
    expect(area(round) - area(bevel)).to.be.closeTo(((Math.PI - 2) / 4) * 1600, 10);
  });

  it("sharp corner falls back to a bevel instead of a long spike", () => {
    const [[contour]] = expandContours(
      [line([0, 0], [400, 20], [0, 40])],
      [stroke(80)]
    );
    expect(Math.max(...xy(contour).map(([x]) => x))).to.be.below(450);
  });

  it("arch keeps one curve per curve, smooth, at an even distance", () => {
    const [[contour]] = expandContours([arch], [stroke(80)]);
    expect(contour.points.filter((p) => p.type).length).to.equal(8);
    expect(contour.points.length).to.equal(18);
    const center = VarPackedPath.fromUnpackedContours([arch]);
    const curves = [...center.iterContourDecomposedSegments(0)].map((s) =>
      s.points.length === 4
        ? new Bezier(s.points)
        : new Bezier([s.points[0], s.points[0], s.points[1], s.points[1]])
    );
    const outline = VarPackedPath.fromUnpackedContours([contour]);
    for (const { points } of outline.iterContourDecomposedSegments(0)) {
      if (points.length !== 4) continue;
      for (const pt of new Bezier(points).getLUT(20)) {
        const d = Math.min(...curves.map((curve) => curve.project(pt).d));
        expect(d).to.be.closeTo(40, 1.2);
      }
    }
  });

  it("closed contour becomes two opposite rings", () => {
    const box = { ...line([0, 0], [400, 0], [400, 400], [0, 400]), isClosed: true };
    const [rings] = expandContours([box], [stroke(80)]);
    expect(rings.map(area)).to.deep.equal([480 * 480, -320 * 320]);
    const reversed = { ...box, points: [...box.points].reverse() };
    const [rings2] = expandContours([reversed], [stroke(80)]);
    expect(rings2.map(area)).to.deep.equal([480 * 480, -320 * 320]);
  });

  it("closed contour smaller than its weight has no counter", () => {
    const box = { ...line([0, 0], [40, 0], [40, 40], [0, 40]), isClosed: true };
    const [rings] = expandContours([box], [stroke(100)]);
    expect(rings.length).to.equal(1);
    expect(area(rings[0])).to.equal(140 * 140);
  });

  it("curve meeting a line at a corner gets trimmed on the inside", () => {
    const contour = {
      isClosed: false,
      points: [
        { x: 0, y: 0 },
        { x: 0, y: 400 },
        c(40, 480),
        c(120, 500),
        { x: 200, y: 500 },
      ],
    };
    const [[result]] = expandContours([contour], [stroke(60)]);
    // no point of the outline is closer to the line than half the weight
    const right = xy(result).filter(([x, y]) => x > 0 && x < 60 && y > 1 && y < 480);
    expect(right.length).to.be.above(0);
    expect(Math.abs(area(result))).to.be.closeTo(60 * (400 + 235), 1500);
  });

  it("trims past the first piece of a subdivided curve", () => {
    const contour = {
      isClosed: false,
      points: [
        { x: 158, y: 228 },
        { x: 158, y: 528 },
        { x: 240, y: 624 },
        c(275, 624),
        c(302, 556),
        { x: 320, y: 420 },
      ],
    };
    for (const weight of [30, 48, 60, 70]) {
      const [[result]] = expandContours([contour], [stroke(weight, "round", "round")]);
      // The corner itself only shows up if the inside could not be trimmed
      expect(xy(result)).to.not.deep.include([240, 624]);
    }
  });

  it("different weights and shapes stay compatible between masters", () => {
    const wide = {
      ...arch,
      points: arch.points.map((p) => ({ ...p, x: p.x * 1.6 + 20, y: p.y * 0.8 })),
    };
    for (const cap of ["butt", "round", "square"]) {
      for (const join of ["miter", "round", "bevel"]) {
        const results = expandContours(
          [arch, wide],
          [stroke(20, cap, join), stroke(180, cap, join)]
        );
        expect(results[0].map(types)).to.deep.equal(results[1].map(types));
      }
    }
  });

  it("dangling handles, lone points and doubled points don't break it", () => {
    const dangling = {
      isClosed: false,
      points: [{ x: 0, y: 0 }, { x: 100, y: 0 }, c(150, 0)],
    };
    expect(area(expandContours([dangling], [stroke(20)])[0][0])).to.equal(2000);
    expect(expandContours([line([5, 5])], [stroke(20)])[0]).to.deep.equal([]);
    expect(expandContours([line([5, 5])], [stroke(20, "round")])[0].length).to.equal(1);
    const doubled = line([0, 0], [0, 0], [100, 0], [100, 0]);
    expect(area(expandContours([doubled], [stroke(20)])[0][0])).to.equal(2000);
  });

  it("every coordinate is finite for awkward input", () => {
    let seed = 7;
    const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    for (let i = 0; i < 120; i++) {
      const points = [];
      for (let j = 0; j < 5; j++) {
        points.push({ x: Math.round(rnd() * 200), y: Math.round(rnd() * 200) });
        if (rnd() > 0.4) {
          points.push(c(Math.round(rnd() * 200), Math.round(rnd() * 200)));
          points.push(c(Math.round(rnd() * 200), Math.round(rnd() * 200)));
        }
      }
      points.push({ x: 100, y: 100 });
      for (const isClosed of [false, true]) {
        const [rings] = expandContours(
          [{ points, isClosed }],
          [stroke(1 + rnd() * 200, "round", ["miter", "round", "bevel"][i % 3])]
        );
        for (const ring of rings) {
          for (const { x, y } of ring.points) {
            expect(Number.isFinite(x) && Number.isFinite(y)).to.equal(true);
          }
        }
      }
    }
  });

  it("weight is stored on the contour, converted in place, and undoable", () => {
    const path = VarPackedPath.fromUnpackedContours([
      line([0, 0], [0, 700]),
      line([100, 0], [100, 700]),
      { ...line([300, 0], [400, 0], [400, 100]), isClosed: true },
    ]);
    const original = path.copy();
    const setChanges = recordChanges({ path }, ({ path }) =>
      setContourStroke(path, 1, { weight: 50 })
    );
    expect(getStrokedContourIndices(path)).to.deep.equal([1]);
    expect(getContourStroke(path, 1)).to.deep.equal(stroke(50));
    expect(path.getPoint(2).attrs[STROKE_ATTR].weight).to.equal(50);
    expect(strokeOutlinePath(path, 1).numPoints).to.equal(4);

    const stroked = path.copy();
    let newIndices;
    const convertChanges = recordChanges({ path }, ({ path }) => {
      newIndices = convertStrokesToShapes([path]);
    });
    expect(newIndices).to.deep.equal([1]);
    expect(path.numContours).to.equal(3);
    expect(path.contourInfo[1].isClosed).to.equal(true);
    expect(getStrokedContourIndices(path)).to.deep.equal([]);

    applyChange({ path }, convertChanges.rollbackChange);
    expect(path).to.deep.equal(stroked);
    applyChange({ path }, setChanges.rollbackChange);
    expect(path.coordinates).to.deep.equal(original.coordinates);
    expect(getStrokedContourIndices(path)).to.deep.equal([]);
  });

  it("gives what the Python version for exporting is tested against", () => {
    // If this is a wanted change: see scripts/rebuild-stroke-expand-test-data.mjs
    for (const { contours, strokes, expected } of getTestData(
      "stroke-expand-test-data.json"
    )) {
      const result = expandContours(contours, strokes);
      // Through JSON, as that has no -0
      expect(JSON.parse(JSON.stringify(result))).to.deep.equal(expected);
    }
  });

  it("is fast enough to redraw on every frame", () => {
    const start = performance.now();
    for (let i = 0; i < 200; i++) {
      expandContours([arch], [stroke(20 + i, "round", "round")]);
    }
    expect((performance.now() - start) / 200).to.be.below(4);
  });
});
