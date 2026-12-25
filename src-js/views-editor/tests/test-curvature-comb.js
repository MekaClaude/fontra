import { expect } from "chai";
import { curvatureCombLength } from "../src/curvature-math.js";

describe("curvature comb length", () => {
  const circle = (radius, ...args) => curvatureCombLength(1 / radius, ...args);

  it("shows the gentle curve of a normal letter", () => {
    expect(circle(250)).to.be.within(40, 80);
  });

  it("gets longer for a tighter curve, up to a limit", () => {
    expect(circle(100)).to.be.above(circle(250));
    expect(circle(10)).to.be.above(circle(100));
    expect(circle(0.01)).to.be.at.most(200);
  });

  it("is the same for both directions, and zero without a bend", () => {
    expect(curvatureCombLength(-0.004)).to.equal(curvatureCombLength(0.004));
    expect(curvatureCombLength(0)).to.equal(0);
  });

  it("follows the em size and the slider", () => {
    expect(circle(500, 2000)).to.be.closeTo(2 * circle(250, 1000), 1e-9);
    expect(circle(250, 1000, 2)).to.be.closeTo(2 * circle(250), 1e-9);
  });
});
