import { expect } from "chai";

import {
  PUPPET_CUSTOM_DATA_KEY,
  buildPuppetCaltFeature,
  buildPuppetOutline,
  clampPuppetWidth,
  flattenUnpackedContours,
  generatePuppetVariants,
  getPuppetStrokes,
  interpolatePuppetStroke,
  mulberry32,
  puppetStrokeToContour,
  puppetStrokeToContours,
  puppetWidthAt,
  sanitizePuppetStrokes,
  skeletonizeContours,
  upsertPuppetCalt,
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

function ringArea(points) {
  let area = 0;
  for (let i = 0; i < points.length; i++) {
    const p = points[i];
    const q = points[(i + 1) % points.length];
    area += p.x * q.y - q.x * p.y;
  }
  return area / 2;
}

describe("puppet skeletonisation", () => {
  it("flattens quad and cubic unpacked contours", () => {
    const quad = flattenUnpackedContours([
      {
        isClosed: true,
        points: [
          { x: 0, y: 0 },
          { x: 100, y: 100, type: "quad" },
          { x: 200, y: 0 },
          { x: 100, y: -50 },
        ],
      },
    ]);
    expect(quad[0].length).to.be.at.least(8);
    const ys = quad[0].map((p) => p.y);
    expect(Math.max(...ys)).to.be.closeTo(50, 2); // quad apex at t=0.5
  });

  it("derives a centred vertical spine for a bar", () => {
    // Prune generously so the corner diagonals (true medial-axis branches
    // to the rectangle's corners) are removed, leaving the stem spine.
    const strokes = skeletonizeContours(
      [
        [
          { x: 0, y: 0 },
          { x: 120, y: 0 },
          { x: 120, y: 300 },
          { x: 0, y: 300 },
        ],
      ],
      { pruneGlyphUnits: 100 }
    );
    expect(strokes.length).to.be.at.least(1);
    const main = strokes.reduce((a, b) => (b.points.length > a.points.length ? b : a));
    for (const dot of main.points) {
      expect(dot.x).to.be.within(35, 85);
      expect(dot.w).to.be.within(80, 145);
    }
    const ys = main.points.map((p) => p.y);
    // Medial axis of a rectangle stops half a width from each end.
    expect(Math.max(...ys) - Math.min(...ys)).to.be.above(150);
  });

  it("finds both arms of an L", () => {
    const strokes = skeletonizeContours([
      [
        { x: 0, y: 0 },
        { x: 300, y: 0 },
        { x: 300, y: 90 },
        { x: 90, y: 90 },
        { x: 90, y: 300 },
        { x: 0, y: 300 },
      ],
    ]);
    const all = strokes.flatMap((s) => s.points);
    expect(all.some((p) => p.x < 70 && p.y > 240)).to.equal(true);
    expect(all.some((p) => p.y < 70 && p.x > 240)).to.equal(true);
  });

  it("derives a closed loop for a donut", () => {
    const strokes = skeletonizeContours([
      [
        { x: 0, y: 0 },
        { x: 300, y: 0 },
        { x: 300, y: 300 },
        { x: 0, y: 300 },
      ],
      [
        { x: 100, y: 100 },
        { x: 100, y: 200 },
        { x: 200, y: 200 },
        { x: 200, y: 100 },
      ],
    ]);
    const closed = strokes.filter((s) => s.closed);
    expect(closed.length).to.equal(1);
    for (const dot of closed[0].points) {
      const d = Math.hypot(dot.x - 150, dot.y - 150);
      expect(d).to.be.within(80, 160);
    }
  });

  it("bakes a closed stroke to outer + inner contours of opposite winding", () => {
    const contours = puppetStrokeToContours({
      closed: true,
      capStart: "round",
      capEnd: "round",
      points: [
        { x: 100, y: 100, w: 40 },
        { x: 300, y: 100, w: 40 },
        { x: 300, y: 300, w: 40 },
        { x: 100, y: 300, w: 40 },
      ],
    });
    expect(contours.length).to.equal(2);
    const areas = contours.map((c) => ringArea(c.points));
    expect(Math.sign(areas[0])).to.not.equal(Math.sign(areas[1]));
    expect(Math.abs(areas[0])).to.be.above(Math.abs(areas[1]));
  });
});

describe("puppet variants + calt", () => {
  const base = [
    {
      capStart: "round",
      capEnd: "round",
      points: [
        { x: 0, y: 0, w: 80 },
        { x: 50, y: 200, w: 90 },
        { x: 10, y: 400, w: 70 },
      ],
    },
  ];

  it("is deterministic per seed and bounded in width", () => {
    const a = generatePuppetVariants(base, { count: 2, seed: 42 });
    const b = generatePuppetVariants(base, { count: 2, seed: 42 });
    expect(a).to.deep.equal(b);
    const other = generatePuppetVariants(base, { count: 1, seed: 7 });
    expect(other[0]).to.not.deep.equal(a[0]);
    for (const variant of a) {
      variant[0].points.forEach((dot, i) => {
        const ratio = dot.w / base[0].points[i].w;
        expect(ratio).to.be.within(0.8, 1.2);
      });
    }
    // PRNG itself: same seed, same sequence.
    const r1 = mulberry32(1);
    const r2 = mulberry32(1);
    expect([r1(), r1(), r1()]).to.deep.equal([r2(), r2(), r2()]);
  });

  it("builds a cycling calt feature and upserts idempotently", () => {
    const groups = [{ base: "a", variants: ["a.001", "a.002"] }];
    const feature = buildPuppetCaltFeature(groups);
    expect(feature).to.include("feature calt {");
    expect(feature).to.include("sub a [a a.001 a.002]' by a.001;");
    expect(feature).to.include("sub a.001 [a a.001 a.002]' by a.002;");
    expect(feature).to.include("sub a.002 [a a.001 a.002]' by a.001;");

    const once = upsertPuppetCalt("languagesystem DFLT dflt;\n", groups);
    const twice = upsertPuppetCalt(once, groups);
    expect(twice).to.equal(once);
    expect(once.match(/feature calt \{/g)).to.have.length(1);
    const cleared = upsertPuppetCalt(once, []);
    expect(cleared).to.not.include("feature calt");
    expect(cleared).to.include("languagesystem");
  });
});
