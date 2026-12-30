import * as studio from "../src/studio-layout.js";
import { categorizeGlyph } from "../src/glyph-categories.js";
import { expect } from "chai";

const layout = studio.normalizeLayout({
  left: [
    { id: "one", panels: ["a", "b", "c"] },
    { id: "two", name: "Second", panels: [] },
  ],
  right: [{ id: "three", panels: ["d"] }],
  hidden: ["e"],
  open: ["a", "d"],
});

const panelsOf = (layout, tabId) => studio.findTab(layout, tabId).tab.panels;
const tabsOf = (layout, side) => layout[side].map(({ id }) => id);

describe("studio-layout tests", () => {
  it("normalizes unusable data", () => {
    for (const value of [null, 12, "x", [], { left: "nope", right: [1, null, {}] }]) {
      const result = studio.normalizeLayout(value);
      expect(result.left).to.deep.equal([]);
      expect(result.right).to.deep.equal([]);
      expect(result.active).to.deep.equal({ left: null, right: null });
      expect(result.toolsPlace).to.equal("left");
      expect(result.floating).to.deep.equal({});
    }
    const { left, right } = studio.normalizeLayout({
      left: [{ id: "x", panels: ["a", "a"] }],
      right: [
        { id: "x", panels: ["b"] },
        { id: "y", panels: ["a"] },
      ],
    });
    expect(left).to.deep.equal([{ id: "x", name: null, panels: ["a"] }]);
    expect(right).to.deep.equal([{ id: "y", name: null, panels: [] }]);
  });

  it("makes one tab of a side that was saved before there were tabs", () => {
    const result = studio.normalizeLayout({
      left: ["a", "b"],
      right: ["c"],
      off: ["b"],
      hidden: ["d"],
      open: ["a"],
      toolsPlace: "top",
    });
    expect(result.left.map(({ panels }) => panels)).to.deep.equal([["a"]]);
    expect(result.right.map(({ panels }) => panels)).to.deep.equal([["c"]]);
    expect(result.hidden).to.deep.equal(["b", "d"]);
    expect(result.toolsPlace).to.equal("top");
    expect(studio.normalizeLayout(result)).to.deep.equal(result);
  });

  it("starts with the draw workspace when the stored state is unreadable", () => {
    for (const string of [null, undefined, "", "{", "[]", '{"current": 3}']) {
      expect(studio.parseStudioState(string)).to.deep.equal(
        studio.defaultStudioState()
      );
    }
  });

  it("round-trips the state through JSON", () => {
    const state = studio.saveWorkspace(
      { ...studio.defaultStudioState(), current: layout },
      "Mine"
    );
    expect(studio.parseStudioState(JSON.stringify(state))).to.deep.equal(state);
  });

  it("shows new built-in workspaces once, and keeps the saved ones", () => {
    const state = studio.saveWorkspace(studio.defaultStudioState(), "Mine");
    const { version, ...oldState } = {
      ...state,
      current: { ...layout, toolsPlace: "bottom", hints: false },
    };
    const result = studio.parseStudioState(JSON.stringify(oldState));
    expect(result.current).to.deep.equal({
      ...studio.defaultStudioState().current,
      toolsPlace: "bottom",
      hints: false,
    });
    expect(result.custom).to.deep.equal(state.custom);
  });

  it("lists every panel and tab of a built-in workspace once", () => {
    for (const workspace of Object.values(studio.BUILTIN_WORKSPACES)) {
      const tabs = [...workspace.left, ...workspace.right];
      const panels = tabs.flatMap((tab) => tab.panels);
      expect(new Set(tabs.map(({ id }) => id)).size).to.equal(tabs.length);
      expect(new Set(panels).size).to.equal(panels.length);
      expect(panels).to.include.members(workspace.open);
    }
  });

  it("moves panels", () => {
    const move = studio.movePanel;
    expect(panelsOf(move(layout, "a", "three", "d"), "three")).to.deep.equal([
      "a",
      "d",
    ]);
    expect(panelsOf(move(layout, "a", "two"), "two")).to.deep.equal(["a"]);
    expect(panelsOf(move(layout, "c", "one", "a"), "one")).to.deep.equal([
      "c",
      "a",
      "b",
    ]);
    expect(move(layout, "e", "one").hidden).to.deep.equal([]);
    expect(move(layout, "a", "one", "a")).to.equal(layout);
    expect(() => move(layout, "a", "nowhere")).to.throw();
    expect(panelsOf(layout, "one")).to.deep.equal(["a", "b", "c"]); // untouched
  });

  it("steps over panels that are not on screen", () => {
    // "b" belongs to a plug-in that is not loaded
    const visible = ["a", "c"];
    expect(panelsOf(studio.stepPanel(layout, "c", -1, visible), "one")).to.deep.equal([
      "c",
      "a",
      "b",
    ]);
    expect(panelsOf(studio.stepPanel(layout, "a", 1, visible), "one")).to.deep.equal([
      "b",
      "c",
      "a",
    ]);
    expect(studio.stepPanel(layout, "a", -1, visible)).to.equal(layout);
    expect(studio.stepPanel(layout, "c", 1, visible)).to.equal(layout);
  });

  it("gives new panels a place, and hides them in a workspace that asks so", () => {
    expect(panelsOf(studio.adoptPanel(layout, "new", "left"), "one").at(-1)).to.equal(
      "new"
    );
    expect(studio.adoptPanel(layout, "e", "left")).to.equal(layout);
    const focus = studio.normalizeLayout(studio.BUILTIN_WORKSPACES.focus);
    expect(studio.adoptPanel(focus, "new").hidden).to.deep.equal(["new"]);
    // Panels that belong to a tab go there, whatever is in view
    const draw = studio.normalizeLayout(studio.BUILTIN_WORKSPACES.draw);
    const adopted = studio.adoptPanel(draw, "characters-glyphs", "right");
    expect(panelsOf(adopted, "space")).to.include("characters-glyphs");
    expect(adopted.active).to.deep.equal(draw.active);
  });

  it("keeps the status bar at the bottom until it is put in a tab", () => {
    const adopted = studio.adoptPanel(layout, studio.STATUS_PANEL);
    expect(studio.isPanelShown(adopted, studio.STATUS_PANEL)).to.equal(false);
    const shown = studio.revealPanel(adopted, studio.STATUS_PANEL, "right");
    expect(studio.isPanelInView(shown, studio.STATUS_PANEL)).to.equal(true);
  });

  it("takes panels out, and puts them back in the tab they belong to", () => {
    const floating = studio.floatPanel(layout, "b", { x: 0, y: 0, width: 300 });
    const hidden = studio.hidePanel(floating, "b");
    expect(studio.isPanelShown(hidden, "b")).to.equal(false);
    expect(hidden.hidden).to.deep.equal(["e", "b"]);
    expect(hidden.floating).to.deep.equal({});
    expect(studio.showPanel(layout, "a")).to.equal(layout);
    expect(panelsOf(studio.showPanel(hidden, "b", "right"), "three")).to.include("b");
    const empty = studio.normalizeLayout({ hidden: ["kerning-manager"] });
    const shown = studio.showPanel(empty, "kerning-manager", "right");
    expect(shown.right).to.deep.equal([
      { id: "space", name: null, panels: ["kerning-manager"] },
    ]);
  });

  it("shows the feature panels in their own workspace only", () => {
    const panels = ["feature-builder", "feature-code"];
    for (const [name, workspace] of Object.entries(studio.BUILTIN_WORKSPACES)) {
      let result = studio.normalizeLayout(workspace);
      for (const identifier of panels) {
        result = studio.adoptPanel(result, identifier, "right");
        expect(
          studio.isPanelShown(result, identifier),
          `${name}: ${identifier}`
        ).to.equal(name === "features");
      }
    }
  });

  it("saves, applies and deletes workspaces", () => {
    let state = { ...studio.defaultStudioState(), current: layout };
    state = studio.saveWorkspace(state, "draw"); // same name as a built-in one
    state = studio.applyWorkspace(state, "draw");
    expect(panelsOf(state.current, "glyphs")).to.include("glyph-search");
    state = studio.applyWorkspace(state, "custom:draw");
    expect(state.current).to.deep.equal(layout);
    state = studio.deleteWorkspace(state, "draw");
    expect(state.custom).to.deep.equal({});
    expect(state.workspace).to.equal(null);
    expect(state.current).to.deep.equal(layout);
    expect(studio.applyWorkspace(state, "custom:gone")).to.equal(state);
  });

  it("renames a saved workspace, and keeps its place", () => {
    let state = studio.defaultStudioState();
    for (const name of ["One", "Two", "Three"]) {
      state = studio.saveWorkspace(state, name);
    }
    const renamed = studio.renameWorkspace(state, "Two", "Deux");
    expect(Object.keys(renamed.custom)).to.deep.equal(["One", "Deux", "Three"]);
    expect(renamed.custom.Deux).to.deep.equal(state.custom.Two);
    expect(renamed.workspace).to.equal("custom:Three");
    const { workspace } = studio.renameWorkspace(state, "Three", "Trois");
    expect(workspace).to.equal("custom:Trois");
    expect(studio.getUnusedWorkspaceName(state, "Four")).to.equal("Four");
    expect(studio.getUnusedWorkspaceName(state, "Two")).to.equal("Two 2");
  });

  it("hides tools, but never the one to select things with", () => {
    const hidden = studio.setToolShown(layout, "knife-tool", false);
    expect(hidden.hiddenTools).to.deep.equal(["knife-tool"]);
    expect(studio.setToolShown(hidden, "knife-tool", true)).to.deep.equal(layout);
    const { hiddenTools } = studio.setToolShown(layout, studio.REQUIRED_TOOL, false);
    expect(hiddenTools).to.deep.equal([]);
  });
});

describe("studio tabs tests", () => {
  it("shows one tab at a side", () => {
    expect(studio.isPanelInView(layout, "a")).to.equal(true);
    const other = studio.setActiveTab(layout, "two");
    expect(studio.isPanelInView(other, "a")).to.equal(false);
    expect(studio.isPanelInView(studio.revealPanel(other, "a"), "a")).to.equal(true);
  });

  it("closes and opens a side", () => {
    const closed = studio.setSideOpen(layout, "left", false);
    expect(studio.isSideVisible(closed, "left")).to.equal(false);
    expect(studio.isPanelInView(closed, "a")).to.equal(false);
    expect(studio.isSideVisible(studio.revealPanel(closed, "a"), "left")).to.equal(
      true
    );
    expect(studio.setSideOpen(closed, "left", true)).to.deep.equal(layout);
    // A floating panel does not depend on it
    const floating = studio.floatPanel(closed, "a", { x: 0, y: 0, width: 300 });
    expect(studio.isPanelInView(floating, "a")).to.equal(true);
  });

  it("adds, renames and removes tabs", () => {
    const { layout: added, tabId } = studio.addTab(layout, "right", "Mine");
    expect(added.active.right).to.equal(tabId);
    expect(studio.addTab(added, "left").tabId).to.not.equal(tabId);
    const renamed = studio.renameTab(added, tabId, " Yours ");
    expect(studio.findTab(renamed, tabId).tab.name).to.equal("Yours");
    expect(
      studio.findTab(studio.renameTab(renamed, tabId, " "), tabId).tab.name
    ).to.equal(null);
    expect(studio.removeTab(added, tabId)).to.deep.equal(layout);
    const removed = studio.removeTab(layout, "one");
    expect(removed.hidden).to.deep.equal(["e", "a", "b", "c"]);
    expect(removed.active.left).to.equal("two");
    expect(studio.removeTab(removed, "one")).to.equal(removed);
  });

  it("moves tabs", () => {
    const swapped = studio.moveTab(layout, "two", "left", "one");
    expect(tabsOf(swapped, "left")).to.deep.equal(["two", "one"]);
    expect(swapped.active.left).to.equal("two");
    const moved = studio.moveTab(layout, "one", "right", "three");
    expect(tabsOf(moved, "right")).to.deep.equal(["one", "three"]);
    expect(moved.active).to.deep.equal({ left: "two", right: "one" });
    expect(studio.moveTab(layout, "one", "left", "one")).to.equal(layout);
  });

  it("has everything at one side", () => {
    const closed = studio.setSideOpen(layout, "right", false);
    const result = studio.moveAllTabs(closed, "right");
    expect(tabsOf(result, "right")).to.deep.equal(["three", "one", "two"]);
    expect(result.active).to.deep.equal({ left: null, right: "three" });
    expect(studio.isSideVisible(result, "left")).to.equal(false);
    expect(studio.isSideVisible(result, "right")).to.equal(true);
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

  it("floats and docks panels, which keep their place in a tab", () => {
    const floating = studio.floatPanel(layout, "b", rect);
    expect(studio.isFloating(floating, "b")).to.equal(true);
    expect(panelsOf(floating, "one")).to.deep.equal(["a", "b", "c"]);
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

describe("fitLines tests", () => {
  const ten = Array(10).fill(10);
  const testData = [
    [ten, 100, { lines: 1, width: 100 }],
    [ten, 500, { lines: 1, width: 100 }],
    [ten, 95, { lines: 2, width: 50 }], // not nine and one
    [ten, 45, { lines: 3, width: 40 }],
    [[10, 10, 30], 40, { lines: 2, width: 30 }],
    [[], 100, { lines: 1, width: 100 }],
  ];
  for (const [widths, available, expected] of testData) {
    it(`${widths} in ${available}`, () => {
      expect(studio.fitLines(widths, available)).to.deep.equal(expected);
    });
  }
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
