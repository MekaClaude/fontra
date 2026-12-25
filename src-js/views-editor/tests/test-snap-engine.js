import { VarPackedPath } from "@fontra/core/var-path.js";
import { expect } from "chai";
import {
  buildSnapTargets,
  getHandleAnchorIndex,
  getMovingPoints,
  hasCurvePoint,
  isSlidingHandle,
  snapDelta,
} from "../src/snap-engine.js";

const lineMetrics = {
  baseline: { value: 0, zone: -16 },
  xHeight: { value: 500, zone: 16 },
};

// 0 on, 1-2 handles, 3 smooth on, 4 on: a curve that runs into a line
const path = VarPackedPath.fromUnpackedContours([
  {
    isClosed: true,
    points: [
      { x: 100, y: 7 },
      { x: 100, y: 200, type: "cubic" },
      { x: 180, y: 300, type: "cubic" },
      { x: 300, y: 300, smooth: true },
      { x: 400, y: 300 },
    ],
  },
]);

const targets = (options) =>
  buildSnapTargets({ path, lineMetrics, xAdvance: 600, ...options });

describe("snap-engine", () => {
  it("snaps to the baseline, and only within reach", () => {
    const t = targets({ excludedPoints: new Set([0]) });
    const near = snapDelta(t, [{ x: 100, y: 7 }], { x: 40, y: -4 }, 8);
    expect(near.delta).to.deep.equal({ x: 40, y: -7 });
    expect(near.y.target.label).to.equal("baseline");
    expect(near.x).to.equal(null);
    const far = snapDelta(t, [{ x: 100, y: 7 }], { x: 40, y: 40 }, 8);
    expect(far.delta).to.deep.equal({ x: 40, y: 40 });
  });

  it("snaps to overshoot, side bearings, guidelines and grid lines", () => {
    const t = targets({
      guidelines: [
        { x: 0, y: 420, angle: 180, name: "bar" },
        { x: 222, y: 0, angle: -90 },
        { x: 50, y: 50, angle: 12 },
      ],
      extraLines: [null, { x: [450], y: [], label: "grid" }],
    });
    const at = (x, y) => snapDelta(t, [{ x, y }], { x: 0, y: 0 }, 5);
    expect(at(1000, -14).delta.y).to.equal(-2);
    expect(at(597, 1000).delta.x).to.equal(3);
    expect(at(220, 418).delta).to.deep.equal({ x: 2, y: 2 });
    expect(at(220, 418).y.target.label).to.equal("bar");
    expect(at(452, 1000).x.target.kind).to.equal("grid");
  });

  it("offers overshoot to round shapes only", () => {
    const t = targets({ allowOvershoot: false });
    expect(snapDelta(t, [{ x: 1000, y: -14 }], { x: 0, y: 0 }, 5).y).to.equal(null);
    expect(hasCurvePoint(path, [0])).to.equal(true);
    expect(hasCurvePoint(path, [4])).to.equal(false);
  });

  it("prefers a metric line over a point that is a little closer", () => {
    const t = targets(); // includes the point at y = 7
    const { y } = snapDelta(t, [{ x: 900, y: 3.6 }], { x: 0, y: 0 }, 20);
    expect(y.target.kind).to.equal("metric");
  });

  it("makes a handle straight, and ignores line metrics for it", () => {
    const t = targets({
      isHandle: true,
      excludedPoints: new Set([1]),
      anchorPoint: { x: 100, y: 7 },
    });
    const result = snapDelta(t, [{ x: 100, y: 200 }], { x: 5, y: 299 }, 8);
    expect(result.delta).to.deep.equal({ x: 0, y: 299 });
    expect(result.x.target.kind).to.equal("straight");
  });

  it("respects the options and the given axes", () => {
    const off = targets({ options: { metrics: false, points: false } });
    expect(snapDelta(off, [{ x: 1, y: 1 }], { x: 0, y: 0 }, 8).delta).to.deep.equal({
      x: 0,
      y: 0,
    });
    const onlyX = snapDelta(targets(), [{ x: 1, y: 1 }], { x: 0, y: 0 }, 8, ["x"]);
    expect(onlyX.delta).to.deep.equal({ x: -1, y: 0 });
  });

  it("knows which points move along", () => {
    expect([...getMovingPoints(path, [0])].sort()).to.deep.equal([0, 1]);
    expect([...getMovingPoints(path, [2])]).to.deep.equal([2]);
    expect(getHandleAnchorIndex(path, 1)).to.equal(0);
    expect(getHandleAnchorIndex(path, 3)).to.equal(undefined);
    expect(isSlidingHandle(path, 2)).to.equal(true);
    expect(isSlidingHandle(path, 1)).to.equal(false);
  });
});
