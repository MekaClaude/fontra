import * as studio from "../src/studio-layout.js";
import { categorizeGlyph } from "../src/glyph-categories.js";
import { expect } from "chai";

const layout = studio.normalizeLayout({
  left: ["a", "b", "c"],
  right: ["d"],
  hidden: ["e"],
  open: ["a", "d"],
});

describe("studio-layout tests", () => {
  it("normalizes unusable data", () => {
    for (const value of [null, 12, "x", [], { left: "nope", right: [1, null] }]) {
      const result = studio.normalizeLayout(value);
      expect(result.left).to.deep.equal([]);
      expect(result.right).to.deep.equal([]);
      expect(result.toolsOnTop).to.equal(false);
    }
    expect(studio.normalizeLayout({ left: ["a", "a"], right: ["a"] })).to.deep.include({
      left: ["a"],
      right: [],
    });
  });

  it("starts with the draw workspace when the stored state is unreadable", () => {
    for (const string of [null, undefined, "", "{", "[]", '{"current": 3}']) {
      expect(studio.parseStudioState(string)).to.deep.equal(
        studio.defaultStudioState()
      );
    }
  });

  it("round-trips the state through JSON", () => {
    const state = studio.saveWorkspace(studio.defaultStudioState(), "Mine");
    expect(studio.parseStudioState(JSON.stringify(state))).to.deep.equal(state);
  });

  it("shows new built-in workspaces once, and keeps the saved ones", () => {
    const state = studio.saveWorkspace(studio.defaultStudioState(), "Mine");
    const { version, ...oldState } = { ...state, current: layout };
    const result = studio.parseStudioState(JSON.stringify(oldState));
    expect(result.current).to.deep.equal(studio.defaultStudioState().current);
    expect(result.custom).to.deep.equal(state.custom);
  });

  it("lists every panel of a built-in workspace once", () => {
    for (const workspace of Object.values(studio.BUILTIN_WORKSPACES)) {
      const all = [...workspace.left, ...workspace.right, ...workspace.hidden];
      expect(new Set(all).size).to.equal(all.length);
      expect(all).to.include.members(workspace.open);
    }
  });

  it("moves panels", () => {
    expect(studio.movePanel(layout, "a", "right", "d").right).to.deep.equal(["a", "d"]);
    expect(studio.movePanel(layout, "a", "right").right).to.deep.equal(["d", "a"]);
    expect(studio.movePanel(layout, "c", "left", "a").left).to.deep.equal([
      "c",
      "a",
      "b",
    ]);
    expect(studio.movePanel(layout, "e", "left").hidden).to.deep.equal([]);
    expect(studio.movePanel(layout, "a", "left", "a")).to.equal(layout);
    expect(() => studio.movePanel(layout, "a", "top")).to.throw();
    expect(layout.left).to.deep.equal(["a", "b", "c"]); // untouched
  });

  it("steps over panels that are not on screen", () => {
    // "b" belongs to a plug-in that is not loaded
    expect(studio.stepPanel(layout, "c", -1, ["a", "c"]).left).to.deep.equal([
      "c",
      "a",
      "b",
    ]);
    expect(studio.stepPanel(layout, "a", 1, ["a", "c"]).left).to.deep.equal([
      "b",
      "c",
      "a",
    ]);
    expect(studio.stepPanel(layout, "a", -1, ["a", "c"])).to.equal(layout);
    expect(studio.stepPanel(layout, "c", 1, ["a", "c"])).to.equal(layout);
  });

  it("gives new panels a place, and hides them in a workspace that asks so", () => {
    expect(studio.adoptPanel(layout, "new", "left").left.at(-1)).to.equal("new");
    expect(studio.adoptPanel(layout, "e", "left")).to.equal(layout);
    const focus = studio.normalizeLayout(studio.BUILTIN_WORKSPACES.focus);
    expect(studio.adoptPanel(focus, "new").hidden).to.deep.equal(["new"]);
  });

  it("saves, applies and deletes workspaces", () => {
    let state = { ...studio.defaultStudioState(), current: layout };
    state = studio.saveWorkspace(state, "draw"); // same name as a built-in one
    state = studio.applyWorkspace(state, "draw");
    expect(state.current.left).to.include("glyph-search");
    state = studio.applyWorkspace(state, "custom:draw");
    expect(state.current).to.deep.equal(layout);
    state = studio.deleteWorkspace(state, "draw");
    expect(state.custom).to.deep.equal({});
    expect(state.workspace).to.equal(null);
    expect(state.current).to.deep.equal(layout);
    expect(studio.applyWorkspace(state, "custom:gone")).to.equal(state);
  });
});

describe("glyph category tests", () => {
  const testData = [
    [{ category: "Letter", case: "upper" }, "uppercase"],
    [{ category: "Letter", case: "lower" }, "lowercase"],
    [{ category: "Letter" }, "other-letters"],
    [{ category: "Number" }, "numbers"],
    [{ category: "Mark" }, "marks"],
    [undefined, "other"],
  ];
  for (const [info, expected] of testData) {
    it(`${JSON.stringify(info)} is ${expected}`, () => {
      expect(categorizeGlyph(info)).to.equal(expected);
    });
  }
});
