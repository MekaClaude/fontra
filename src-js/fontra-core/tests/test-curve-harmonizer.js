import {
  ROUND,
  curveStraightLines,
  getCurveSegments,
  getLineSegments,
  getSegmentShape,
  harmonize,
  measureFlow,
  measureTension,
  polygonArea,
  setTension,
} from "@fontra/core/curve-harmonizer.js";
import { VarPackedPath } from "@fontra/core/var-path.js";
import { Bezier } from "bezier-js";
import { expect } from "chai";

const on = (x, y, smooth = true) => (smooth ? { x, y, smooth } : { x, y });
const off = (x, y) => ({ x, y, type: "cubic" });
const closed = (...contours) =>
  VarPackedPath.fromUnpackedContours(
    contours.map((points) => ({ points, isClosed: true }))
  );

function ellipse(cx, cy, rx, ry, t = ROUND, direction = 1) {
  const points = [];
  let [x, y] = [1, 0];
  for (let i = 0; i < 4; i++) {
    points.push(on(Math.round(cx + rx * x), Math.round(cy + ry * y)));
    points.push(
      off(Math.round(cx + rx * (x - y * t)), Math.round(cy + ry * (x * t + y)))
    );
    points.push(
      off(Math.round(cx + rx * (x * t - y)), Math.round(cy + ry * (x + y * t)))
    );
    [x, y] = [-y, x];
  }
  return direction > 0 ? points : [points[0], ...points.slice(1).reverse()];
}

// A bowl as a beginner draws it: the handles are in line, but all different
const bumpy = () =>
  closed([
    on(600, 350),
    off(600, 620),
    off(420, 700),
    on(320, 700),
    off(180, 700),
    off(50, 480),
    on(50, 340),
    off(50, 250),
    off(100, 0),
    on(310, 0),
    off(520, 0),
    off(600, 220),
  ]);

const area = (path) => {
  let sum = 0;
  for (const { indices } of getCurveSegments(path)) {
    const bezier = new Bezier(indices.map((i) => path.getPoint(i)));
    const lut = bezier.getLUT(200);
    for (let i = 0; i < 200; i++) {
      sum += (lut[i].x * lut[i + 1].y - lut[i + 1].x * lut[i].y) / 2;
    }
  }
  return sum;
};

describe("curve-harmonizer", () => {
  it("measures a circle as round, with perfect flow", () => {
    const path = closed(ellipse(300, 300, 300, 300));
    expect(measureTension(path)).to.be.closeTo(ROUND, 0.002);
    expect(measureFlow(path)).to.be.above(0.99);
  });

  it("knows an S and a line have no fullness", () => {
    const s = [on(0, 0), off(100, 0), off(0, 100), on(100, 100)];
    expect(getSegmentShape(s)).to.equal(undefined);
    expect(
      measureTension(closed([on(0, 0, false), on(9, 0, false), on(9, 9, false)]))
    ).to.equal(undefined);
  });

  it("sets and measures the same tension", () => {
    for (const tension of [0.4, 0.5, ROUND, 0.62, 0.8, 1]) {
      const path = setTension(bumpy(), getCurveSegments(bumpy()), tension);
      expect(measureTension(path)).to.be.closeTo(tension, 0.01);
    }
  });

  it("keeps a circle round that is built from eight points", () => {
    const points = [];
    for (let i = 0; i < 8; i++) {
      const a = (i * Math.PI) / 4;
      const b = a + Math.PI / 4;
      const k = (4 / 3) * Math.tan(Math.PI / 16) * 1000;
      points.push(
        on(1000 * Math.cos(a), 1000 * Math.sin(a)),
        off(1000 * Math.cos(a) - k * Math.sin(a), 1000 * Math.sin(a) + k * Math.cos(a)),
        off(1000 * Math.cos(b) + k * Math.sin(b), 1000 * Math.sin(b) - k * Math.cos(b))
      );
    }
    const path = closed(points);
    expect(measureTension(path)).to.be.closeTo(ROUND, 0.002);
    const same = setTension(path, getCurveSegments(path), ROUND);
    path.coordinates.forEach((value, i) =>
      expect(same.coordinates[i]).to.be.closeTo(value, 1.5)
    );
  });

  it("only changes handles, and only those of the selection", () => {
    const path = bumpy();
    const segments = getCurveSegments(path, [1]);
    expect(segments.length).to.equal(1);
    const newPath = setTension(path, segments, 0.7);
    expect(newPath.pointTypes).to.deep.equal(path.pointTypes);
    for (let i = 0; i < path.numPoints; i++) {
      const isSame =
        newPath.getPoint(i).x === path.getPoint(i).x &&
        newPath.getPoint(i).y === path.getPoint(i).y;
      expect(isSame, `${i}`).to.equal(![1, 2].includes(i));
    }
  });

  it("makes the inside fuller, more so in a bold letter", () => {
    const getInside = (stem) => {
      const path = closed(
        ellipse(300, 350, 300, 350),
        ellipse(300, 350, 300 - stem, 350 - stem, ROUND, -1)
      );
      const newPath = setTension(path, getCurveSegments(path), ROUND, {
        optical: true,
      });
      const segments = getCurveSegments(newPath);
      const measure = (index) =>
        measureTension(
          newPath,
          segments.filter(({ contourIndex }) => contourIndex === index)
        );
      expect(measure(0)).to.be.closeTo(ROUND, 0.005);
      return measure(1);
    };
    expect(getInside(40)).to.be.within(ROUND + 0.005, ROUND + 0.03);
    expect(getInside(180)).to.be.above(getInside(40) + 0.02);
  });

  for (const keepPoints of [true, false]) {
    it(`makes a bumpy bowl flow, keepPoints: ${keepPoints}`, () => {
      const path = bumpy();
      expect(measureFlow(path)).to.be.below(0.8);
      const newPath = harmonize(path, getCurveSegments(path), { keepPoints });
      expect(measureFlow(newPath)).to.be.above(0.97);
      expect(newPath.getBounds()).to.deep.equal(path.getBounds());
      expect(newPath.pointTypes).to.deep.equal(path.pointTypes);
      // About as much black as before
      expect(area(newPath) / area(path)).to.be.within(0.93, 1.07);
      if (keepPoints) {
        for (const i of [0, 3, 6, 9]) {
          expect(newPath.getPoint(i)).to.deep.equal(path.getPoint(i));
        }
      }
    });
  }

  it("repairs a handle that was pulled much too far", () => {
    const good = closed(ellipse(300, 350, 250, 350));
    const path = good.copy();
    path.setPointPosition(1, 550, 350 + 2 * (good.getPoint(1).y - 350));
    expect(measureFlow(path)).to.be.lessThan(0.9);
    const result = harmonize(path, getCurveSegments(path));
    expect(measureFlow(result)).to.be.greaterThan(0.97);
    result.coordinates.forEach((value, i) =>
      expect(value).to.be.closeTo(good.coordinates[i], 4)
    );
  });

  it("does nothing at strength 0, and little to what is good already", () => {
    const path = bumpy();
    expect(harmonize(path, getCurveSegments(path), { strength: 0 })).to.deep.equal(
      path
    );
    const good = closed(ellipse(300, 350, 280, 350));
    const newPath = harmonize(good, getCurveSegments(good));
    good.coordinates.forEach((value, i) =>
      expect(newPath.coordinates[i]).to.be.closeTo(value, 1)
    );
  });

  it("leaves an S-curve's turning point and corners alone", () => {
    const path = VarPackedPath.fromUnpackedContours([
      {
        points: [
          on(0, 0, false),
          off(50, 100),
          off(100, 100),
          on(150, 50),
          off(200, 0),
          off(250, 0),
          on(300, 100, false),
        ],
        isClosed: false,
      },
    ]);
    const newPath = harmonize(path, getCurveSegments(path));
    for (const i of [0, 3, 6]) {
      expect(newPath.getPoint(i)).to.deep.equal(path.getPoint(i));
    }
  });

  it("turns a diamond into an ellipse", () => {
    const path = closed([
      on(300, 0, false),
      on(600, 300, false),
      on(300, 600, false),
      on(0, 300, false),
    ]);
    const [newPath] = curveStraightLines([path], getLineSegments(path));
    expect(newPath.numPoints).to.equal(12);
    expect(newPath.getBounds()).to.deep.equal({
      xMin: 0,
      yMin: 0,
      xMax: 600,
      yMax: 600,
    });
    expect(measureTension(newPath)).to.be.closeTo(ROUND, 0.003);
    expect(measureFlow(newPath)).to.be.above(0.98);
  });

  it("curves one side of a rectangle into a half circle, in all masters", () => {
    const box = (w) =>
      closed([on(0, 0, false), on(w, 0, false), on(w, 500, false), on(0, 500, false)]);
    const paths = [box(200), box(400)];
    const [a, b] = curveStraightLines(paths, getLineSegments(paths[0], [2, 3]));
    expect(a.numPoints).to.equal(6);
    expect(a.pointTypes).to.deep.equal(b.pointTypes);
    expect(a.getBounds().yMax).to.be.closeTo(600, 1);
    expect(b.getBounds().yMax).to.be.closeTo(700, 1);
  });

  it("survives an open curve, a single point and no handles", () => {
    const path = VarPackedPath.fromUnpackedContours([
      { points: [on(0, 0), on(100, 50), on(200, 0)], isClosed: false },
      { points: [on(5, 5)], isClosed: false },
      { points: [off(5, 5), off(9, 9)], isClosed: true },
      { points: [on(0, 0), off(0, 0), off(100, 50), on(100, 100)], isClosed: false },
    ]);
    const [curved] = curveStraightLines([path], getLineSegments(path));
    expect(curved.getNumPointsOfContour(0)).to.equal(7);
    for (const newPath of [
      harmonize(curved, getCurveSegments(curved)),
      setTension(curved, getCurveSegments(curved), 0.9, { optical: true }),
    ]) {
      expect(newPath.coordinates.every(Number.isFinite)).to.equal(true);
    }
  });

  it("measures area with a sign", () => {
    const square = [on(0, 0), on(10, 0), on(10, 10), on(0, 10)];
    expect(polygonArea(square)).to.equal(100);
    expect(polygonArea([...square].reverse())).to.equal(-100);
  });
});
