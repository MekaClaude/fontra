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
      expect(result.toolsPlace).to.equal("top");
      expect(result.floating).to.deep.equal({});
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

describe("panel list tests", () => {
  it("turns panels off and on without losing their place", () => {
    const off = studio.hidePanel(layout, "b");
    expect(studio.isPanelShown(off, "b")).to.equal(false);
    expect(off.left).to.deep.equal(["a", "b", "c"]);
    expect(studio.showPanel(off, "b")).to.deep.equal(layout);
    expect(studio.showPanel(layout, "e", "left").left).to.deep.equal([
      ...layout.left,
      "e",
    ]);
  });

  it("reorders panels, and leaves those that are off, off", () => {
    const off = studio.hidePanel(layout, "b");
    const moved = studio.arrangePanel(off, "b", "right", "d");
    expect(moved.right).to.deep.equal(["b", "d"]);
    expect(studio.isPanelShown(moved, "b")).to.equal(false);
    const swapped = studio.arrangePanel(layout, "c", "left", "a");
    expect(swapped.left).to.deep.equal(["c", "a", "b"]);
    expect(studio.isPanelShown(swapped, "c")).to.equal(true);
  });

  it("lists every existing panel once", () => {
    const sides = new Map([
      ["a", "left"],
      ["b", "left"],
      ["d", "right"],
      ["e", "left"],
    ]);
    const rows = studio.getPanelListRows(studio.hidePanel(layout, "a"), sides);
    expect(rows).to.deep.equal([
      { identifier: "a", side: "left", isShown: false },
      { identifier: "b", side: "left", isShown: true },
      { identifier: "e", side: "left", isShown: false },
      { identifier: "d", side: "right", isShown: true },
    ]);
  });
});

describe("floating panel tests", () => {
  it("finds the place where the tools are dropped", () => {
    const size = { width: 1000, height: 800 };
    const place = (x, y) => studio.getToolsPlaceAtPoint({ x, y }, size);
    expect(place(500, 50)).to.equal("top");
    expect(place(500, 700)).to.equal("bottom");
    expect(place(20, 400)).to.equal("left");
    expect(place(20, 790)).to.equal("bottom");
  });

  const rect = { x: 10, y: 20, width: 300, height: null };
  const area = { x: 40, y: 80, width: 1000, height: 600 };

  it("floats and docks panels, which keep their place on a side", () => {
    const floating = studio.floatPanel(layout, "b", rect);
    expect(studio.isFloating(floating, "b")).to.equal(true);
    expect(floating.left).to.deep.equal(["a", "b", "c"]);
    expect(studio.dockPanel(floating, "b")).to.deep.equal(layout);
  });

  it("survives being stored, and drops what is unusable", () => {
    const { floating } = studio.normalizeLayout({
      floating: { a: rect, b: { x: 1 }, c: { x: 0, y: 0, width: 5, height: 5 } },
    });
    expect(floating.a).to.deep.equal(rect);
    expect(Object.keys(floating)).to.deep.equal(["a", "c"]);
    expect(floating.c.width).to.be.above(100);
  });

  it("explodes panels without overlap, inside the area", () => {
    const panels = ["left", "left", "left", "right", "right"].map((side, index) => ({
      identifier: `${index}`,
      side,
      width: 200,
      height: 280,
    }));
    const rects = Object.values(studio.explodePanels(panels, area));
    expect(rects.length).to.equal(5);
    for (const [i, a] of rects.entries()) {
      expect(a.x).to.be.at.least(area.x);
      expect(a.x + a.width).to.be.at.most(area.x + area.width);
      expect(a.y + a.height).to.be.at.most(area.y + area.height);
      for (const b of rects.slice(i + 1)) {
        const overlaps =
          a.x < b.x + b.width &&
          b.x < a.x + a.width &&
          a.y < b.y + b.height &&
          b.y < a.y + a.height;
        expect(overlaps).to.equal(false);
      }
    }
  });

  it("keeps panels within reach", () => {
    const far = studio.keepInView({ ...rect, x: 5000, y: -50 }, area);
    expect(far.x).to.be.below(area.x + area.width);
    expect(far.y).to.equal(area.y);
  });

  it("sticks to other panels when close", () => {
    const other = { x: 100, y: 100, width: 200, height: 200 };
    const moving = { x: 305, y: 104, width: 220, height: 90 };
    expect(studio.snapRect(moving, [other])).to.deep.include({ x: 308, y: 100 });
    expect(studio.snapRect({ ...moving, x: 400, y: 160 }, [other])).to.deep.include({
      x: 400,
      y: 160,
    });
  });
});

describe("comfortable width tests", () => {
  it("knows which panels need more room than a sidebar gives", () => {
    expect(studio.getComfortableWidth("characters-glyphs")).to.be.above(400);
    expect(studio.getComfortableWidth("some-plugin")).to.equal(300);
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
