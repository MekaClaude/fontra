import { expect } from "chai";

import {
  PUPPET_CUSTOM_DATA_KEY,
  buildPuppetOutline,
  clampPuppetWidth,
  getPuppetStrokes,
  interpolatePuppetStroke,
  puppetStrokeToContour,
  puppetWidthAt,
  sanitizePuppetStrokes,
  withPuppetStrokes,
} from "@fontra/core/puppet-stroke.js";

function orient(a, b, c) {
  return (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);
}

function segmentsCross(p1, p2, p3, p4) {
  const o1 = orient(p1, p2, p3);
  const o2 = orient(p1, p2, p4);
  const o3 = orient(p3, p4, p1);
  const o4 = orient(p3, p4, p2);
  return (
    ((o1 > 0 && o2 < 0) || (o1 < 0 && o2 > 0)) &&
    ((o3 > 0 && o4 < 0) || (o3 < 0 && o4 > 0))
  );
}

function isSimplePolygon(ring) {
  const n = ring.length;
  for (let i = 0; i < n; i++) {
    for (let j = i + 2; j < n; j++) {
      if (i === 0 && j === n - 1) continue;
      if (segmentsCross(ring[i], ring[(i + 1) % n], ring[j], ring[(j + 1) % n])) return false;
    }
  }
  return true;
}

describe("puppet stroke geometry", () => {
  it("reproduces the end dots exactly", () => {
    const dots = [
      { x: 10, y: 20, w: 30 },
      { x: 110, y: 60, w: 70 },
      { x: 210, y: 20, w: 40 },
    ];
    const samples = interpolatePuppetStroke(dots);
    expect(samples[0]).to.deep.equal(dots[0]);
    expect(samples[samples.length - 1]).to.deep.equal(dots[2]);
  });

  it("keeps the width profile monotone without overshoot", () => {
    const dots = [
      { x: 0, y: 0, w: 20 },
      { x: 100, y: 0, w: 100 },
      { x: 200, y: 0, w: 35 },
    ];
    let prev = -Infinity;
    for (let t = 0; t <= 1.0001; t += 0.05) {
      const w = puppetWidthAt(dots, 0, t);
      expect(w).to.be.within(20, 100);
      expect(w).to.be.at.least(prev);
      prev = w;
    }
    prev = Infinity;
    for (let t = 0; t <= 1.0001; t += 0.05) {
      const w = puppetWidthAt(dots, 1, t);
      expect(w).to.be.within(35, 100);
      expect(w).to.be.at.most(prev);
      prev = w;
    }
    expect(puppetWidthAt(dots, 0, 0.5)).to.equal(60);
  });

  it("builds a simple outline with the requested straight width", () => {
    const dots = [
      { x: 0, y: 0, w: 50 },
      { x: 200, y: 0, w: 50 },
    ];
    const ring = buildPuppetOutline(interpolatePuppetStroke(dots));
    const ys = ring.map((p) => p.y);
    expect(Math.max(...ys) - Math.min(...ys)).to.be.closeTo(50, 1);
    expect(isSimplePolygon(ring)).to.equal(true);
  });

  it("keeps tight corners simple (L, arch, narrow hairpin)", () => {
    const cases = [
      [
        { x: 0, y: 0, w: 60 },
        { x: 0, y: 300, w: 60 },
        { x: 300, y: 300, w: 60 },
      ],
      [
        { x: 0, y: 0, w: 90 },
        { x: 0, y: 160, w: 90 },
        { x: 170, y: 160, w: 90 },
      ],
      [
        { x: 0, y: 0, w: 50 },
        { x: 60, y: 80, w: 50 },
        { x: 0, y: 160, w: 50 },
      ],
    ];
    for (const dots of cases) {
      const ring = buildPuppetOutline(interpolatePuppetStroke(dots));
      expect(isSimplePolygon(ring)).to.equal(true);
    }
  });

  it("bakes a finite closed contour and rejects degenerate strokes", () => {
    const contour = puppetStrokeToContour([
      { x: 0, y: 0, w: 50 },
      { x: 200, y: 0, w: 50 },
    ]);
    expect(contour).to.not.equal(null);
    expect(contour.isClosed).to.equal(true);
    expect(contour.points.length).to.be.at.least(3);
    for (const p of contour.points) {
      expect(Number.isFinite(p.x)).to.equal(true);
      expect(Number.isFinite(p.y)).to.equal(true);
    }
    expect(puppetStrokeToContour([{ x: 0, y: 0, w: 10 }])).to.equal(null);
  });
});

describe("puppet skeleton customData", () => {
  it("round-trips strokes through with/get and preserves other keys", () => {
    const strokes = [
      { capStart: "round", capEnd: "butt", points: [{ x: 1, y: 2, w: 30 }, { x: 3, y: 4, w: 40 }] },
    ];
    const customData = withPuppetStrokes({ other: 1 }, strokes);
    expect(customData.other).to.equal(1);
    expect(customData[PUPPET_CUSTOM_DATA_KEY].version).to.equal(1);
    expect(getPuppetStrokes(customData)).to.deep.equal(strokes);
    // Deep copy: mutating the result must not mutate the stored value.
    const loaded = getPuppetStrokes(customData);
    loaded[0].points[0].x = 999;
    expect(getPuppetStrokes(customData)[0].points[0].x).to.equal(1);
  });

  it("drops the key when strokes are empty and tolerates garbage", () => {
    const customData = withPuppetStrokes({ a: 1 }, { strokes: [] });
    expect(customData).to.deep.equal({ a: 1 });
    expect(getPuppetStrokes(null)).to.deep.equal([]);
    expect(getPuppetStrokes({})).to.deep.equal([]);
    expect(getPuppetStrokes({ [PUPPET_CUSTOM_DATA_KEY]: { strokes: "nope" } })).to.deep.equal([]);
    expect(
      sanitizePuppetStrokes({
        strokes: [
          { capStart: "nonsense", capEnd: "butt", points: [{ x: 1, y: 2, w: 3 }, { x: "x", y: 2, w: 3 }] },
          null,
          { points: [] },
        ],
      })
    ).to.deep.equal([
      { capStart: "round", capEnd: "butt", points: [{ x: 1, y: 2, w: 3 }] },
    ]);
  });

  it("clamps widths", () => {
    expect(clampPuppetWidth(-5)).to.equal(1);
    expect(clampPuppetWidth(99999)).to.equal(1200);
    expect(clampPuppetWidth("junk")).to.equal(1);
  });
});
