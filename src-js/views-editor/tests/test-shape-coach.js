import { VarPackedPath } from "@fontra/core/var-path.js";
import { expect } from "chai";
import { analyzeShape, canFix, describeShort, fixFinding } from "../src/shape-coach.js";
import { TUTORIALS } from "../src/shape-coach-tutorials.js";

const lineMetrics = {
  baseline: { value: 0, zone: -16 },
  xHeight: { value: 500, zone: 16 },
  capHeight: { value: 700, zone: 16 },
  descender: { value: -200, zone: -16 },
};

const on = (x, y, smooth) => ({ x, y, ...(smooth ? { smooth } : {}) });
const off = (x, y) => ({ x, y, type: "cubic" });
const makePath = (points, isClosed = true) =>
  VarPackedPath.fromUnpackedContours([{ points, isClosed }]);
const analyze = (path) => analyzeShape(path, { lineMetrics });
const kinds = (path) => analyze(path).map(({ kind }) => kind);
const find = (path, kind) => analyze(path).find((finding) => finding.kind === kind);

const stem = (y0, y1 = y0) =>
  makePath([on(100, y0), on(100, 700), on(200, 700), on(200, y1)]);

// An ellipse with even handles
function round(yMin, yMax, k = 0.55) {
  const [cx, cy, rx, ry] = [250, (yMin + yMax) / 2, 200, (yMax - yMin) / 2];
  return makePath([
    on(cx, yMin, true),
    off(cx - rx * k, yMin),
    off(cx - rx, cy - ry * k),
    on(cx - rx, cy, true),
    off(cx - rx, cy + ry * k),
    off(cx - rx * k, yMax),
    on(cx, yMax, true),
    off(cx + rx * k, yMax),
    off(cx + rx, cy + ry * k),
    on(cx + rx, cy, true),
    off(cx + rx, cy - ry * k),
    off(cx + rx * k, yMin),
  ]);
}

describe("shape-coach", () => {
  it("has a tutorial for every finding it can report", () => {
    for (const [kind, tutorial] of Object.entries(TUTORIALS)) {
      expect(tutorial.title, kind).to.be.a("string");
      expect(tutorial.steps.length, kind).to.be.above(0);
      expect(tutorial.after.shape, kind).to.be.a("string");
    }
  });

  it("tells whether a straight line touches the baseline", () => {
    expect(kinds(stem(0))).to.deep.equal(["line-on-line", "line-on-line"]);
    const finding = find(stem(3), "line-off-line");
    expect(finding.metric.name).to.equal("baseline");
    expect(describeShort(finding)).to.equal("3 units above baseline");
    expect(describeShort(find(stem(-1), "line-off-line"))).to.equal(
      "1 unit below baseline"
    );
    expect(kinds(stem(90))).to.not.include("line-off-line");
  });

  it("checks the foot of a stem that is a single line", () => {
    const line = (y) => makePath([on(100, y), on(100, 700)], false);
    expect(kinds(line(0))).to.deep.equal(["line-on-line", "line-on-line"]);
    expect(kinds(line(-8))).to.include("line-off-line");
    expect(kinds(line(8))).to.include("line-off-line");
  });

  it("notices a line with only one end on the baseline", () => {
    const finding = find(stem(0, 2), "line-tilted");
    expect(finding.touches).to.equal(true);
    expect(describeShort(finding)).to.equal("one end off baseline");
    expect(find(stem(0, 6), "line-tilted")?.touches).to.equal(true);
    expect(kinds(stem(0, 30))).to.not.include("line-tilted"); // a slanted cut
  });

  it("does not take the top of a thin serif for a mistake", () => {
    const serif = makePath([on(0, 0), on(0, 18), on(300, 18), on(300, 0)]);
    expect(kinds(serif)).to.deep.equal(["line-on-line"]);
  });

  it("judges overshoot", () => {
    expect(kinds(round(-12, 512))).to.deep.equal([
      "round-overshoot",
      "round-overshoot",
    ]);
    expect(kinds(round(0, 500))).to.deep.equal(["round-flat", "round-flat"]);
    expect(kinds(round(9, 512))[0]).to.equal("round-short");
    expect(kinds(round(-40, 512))[0]).to.equal("round-far");
  });

  it("ignores the inside of a thin round letter", () => {
    const outer = round(-12, 512);
    outer.appendPath(round(8, 492));
    expect(kinds(outer)).to.not.include("round-short");
  });

  const flaws = {
    "line-off-line": stem(4),
    "round-flat": round(0, 512),
    "round-short": round(6, 512),
    "round-far": round(-45, 512),
    "handles-short": makePath([
      on(0, 100),
      off(0, 150),
      off(250, 300),
      on(300, 300),
      on(300, 100),
    ]),
    "handles-uneven": makePath([
      on(0, 100),
      off(0, 280),
      off(260, 300),
      on(300, 300),
      on(300, 100),
    ]),
    "handle-long": makePath([
      on(0, 100),
      off(0, 360),
      off(150, 300),
      on(300, 300),
      on(300, 100),
    ]),
    "handle-tilted": makePath([
      on(0, 100),
      off(6, 210),
      off(130, 300),
      on(300, 300),
      on(300, 100),
    ]),
    "kink": makePath([
      on(0, 100),
      off(0, 210),
      off(150, 300),
      on(300, 300),
      off(420, 288),
      off(600, 210),
      on(600, 100),
    ]),
    "extreme-missing": makePath([on(0, 100), off(0, 400), off(300, 400), on(300, 100)]),
    "line-tilted": stem(0, 2),
  };
  for (const [kind, path] of Object.entries(flaws)) {
    it(`finds and fixes: ${kind}`, () => {
      const finding = find(path, kind);
      expect(finding, "found").to.not.equal(undefined);
      expect(canFix(finding)).to.equal(true);
      const fixed = path.copy();
      expect(fixFinding(fixed, finding)).to.equal(true);
      expect(find(fixed, kind), "gone after the fix").to.equal(undefined);
      // The fix must not replace one problem with another
      const problems = (p) => analyze(p).filter(({ level }) => level !== "good").length;
      expect(problems(fixed)).to.be.below(problems(path));
    });
  }

  it("leaves a clear corner and a slanted join alone", () => {
    expect(
      kinds(
        makePath([on(0, 100), off(0, 210), off(130, 300), on(300, 300), on(200, 100)])
      )
    ).to.not.include("kink");
    // The handle continues the slanted line
    const slanted = makePath([
      on(0, 110),
      on(10, 210, true),
      off(20, 310),
      off(120, 400),
      on(300, 400),
      on(300, 110),
    ]);
    expect(kinds(slanted)).to.not.include("handle-tilted");
    expect(kinds(slanted)).to.not.include("kink");
  });

  it("is quick enough to run on every frame", () => {
    const path = round(-12, 512);
    for (let i = 0; i < 20; i++) {
      path.appendPath(round(100 + i, 400 - i));
    }
    analyze(path);
    let fastest = Infinity; // not the average: other programs may be busy
    for (let i = 0; i < 20; i++) {
      const start = performance.now();
      analyze(path);
      fastest = Math.min(fastest, performance.now() - start);
    }
    // 252 points. A frame is 16 ms; leave room for a slow machine.
    expect(fastest).to.be.below(8);
  });

  it("ignores the x-height for the bar of a capital", () => {
    const bar = (top) => [on(50, 315), on(50, 485), on(400, 485), on(400, top)];
    const box = (y0, y1) => [on(0, y0), on(0, y1), on(50, y1), on(50, y0)];
    const capital = VarPackedPath.fromUnpackedContours([
      { points: box(0, 700), isClosed: true },
      { points: bar(315), isClosed: true },
    ]);
    expect(kinds(capital)).to.not.include("line-off-line");
    const small = VarPackedPath.fromUnpackedContours([
      { points: box(0, 485), isClosed: true },
    ]);
    expect(kinds(small)).to.include("line-off-line");
  });

  it("accepts a flat top between two curves as overshoot", () => {
    const path = makePath([
      on(0, 350, true),
      off(0, 550),
      off(100, 710),
      on(250, 710, true),
      on(350, 710, true),
      off(500, 710),
      off(600, 550),
      on(600, 350, true),
      off(600, 150),
      off(500, -10),
      on(350, -10, true),
      on(250, -10, true),
      off(100, -10),
      off(0, 150),
    ]);
    const findings = analyze(path);
    expect(findings.map(({ kind }) => kind)).to.not.include("line-off-line");
    expect(findings.filter(({ kind }) => kind === "round-overshoot").length).to.equal(
      2
    );
    expect(findings.map(describeShort)).to.include("overshoot 10 units");
  });
});
