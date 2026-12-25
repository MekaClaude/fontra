import { getNewBundledPlugins } from "@fontra/core/bundled-plugins.js";
import { expect } from "chai";

const A = "/localplugins/commonform/";
const B = "/localplugins/sketch-layer/";
const NEW = "/localplugins/brand-new/";

describe("bundled-plugins", () => {
  const news = (...args) => getNewBundledPlugins(...args).newAddresses;

  it("enables everything on the first run", () => {
    expect(news([A, B], [], null)).to.deep.equal([A, B]);
  });

  it("respects a list that was there before the first run", () => {
    expect(news([A, B], [A], null)).to.deep.equal([]);
  });

  it("adds what is new since an older version, but nothing that was removed", () => {
    expect(news([A, B, NEW], [A], "1")).to.deep.equal([NEW]);
  });

  it("offers each plug-in only once", () => {
    const { seedValue } = getNewBundledPlugins([A, B, NEW], [A], "1");
    expect(news([A, B, NEW], [A], seedValue)).to.deep.equal([]);
    expect(news([A, B, NEW, "/x/"], [A], seedValue)).to.deep.equal(["/x/"]);
  });

  it("survives a damaged value", () => {
    expect(news([A, NEW], [], "{oops")).to.deep.equal([NEW]);
  });
});
