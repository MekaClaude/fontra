import {
  findShortCutConflicts,
  getCandidatesForKey,
  getPrintedDigitKeys,
  groupShortCuts,
  isSameShortCut,
  matchEventModifiers,
  matchesShortCutSearch,
} from "@fontra/core/shortcuts.js";
import { commandKeyProperty } from "@fontra/core/utils.ts";
import { expect } from "chai";

const azerty = new Map(
  ["à", "&", "é", '"', "'", "(", "-", "è", "_", "ç"].map((key, i) => [`Digit${i}`, key])
);
const printed = getPrintedDigitKeys(azerty);

describe("shortcuts", () => {
  it("knows the number keys of a French keyboard", () => {
    expect(printed["&"]).to.equal("1");
    expect(printed["-"]).to.equal("6");
    expect(getPrintedDigitKeys(null)).to.deep.equal({});
  });

  it("finds both what is printed on a number key and the number", () => {
    const items = { "-": ["zoom-out"], "6": ["ruler"], "q": ["menu"] };
    expect(getCandidatesForKey(items, "-", "Digit6")).to.deep.equal([
      "zoom-out",
      "ruler",
    ]);
    expect(getCandidatesForKey(items, "6", "Digit6")).to.deep.equal(["ruler"]);
    expect(getCandidatesForKey(items, "-", "NumpadSubtract")).to.deep.equal([
      "zoom-out",
    ]);
    expect(getCandidatesForKey(items, "x", "KeyX")).to.deep.equal([]);
  });

  it("matches the command key with the key of the platform", () => {
    const event = { [commandKeyProperty]: true };
    expect(matchEventModifiers({ baseKey: "z", commandKey: true }, event)).to.equal(
      true
    );
    expect(matchEventModifiers({ baseKey: "z" }, event)).to.equal(false);
  });

  it("compares short cuts by the keys that give them", () => {
    const one = { baseKey: "1" };
    expect(isSameShortCut(one, { baseKey: "&" }, printed)).to.equal(true);
    expect(isSameShortCut(one, { baseKey: "&" })).to.equal(false);
    expect(isSameShortCut(one, { baseKey: "1", shiftKey: false })).to.equal(true);
    expect(isSameShortCut(one, { baseKey: "1", shiftKey: true })).to.equal(false);
    expect(
      isSameShortCut(
        { baseKey: "a", commandKey: true },
        { baseKey: "a", [commandKeyProperty]: true }
      )
    ).to.equal(true);
    expect(isSameShortCut({}, {})).to.equal(false);
  });

  it("finds conflicts, and what the other command keeps", () => {
    const shortCuts = {
      self: [{ baseKey: "1" }],
      pointer: [{ baseKey: "1" }],
      delete: [{ baseKey: "Delete" }, { baseKey: "Backspace" }],
      zoomOut: [{ baseKey: "-", commandKey: true }],
    };
    const find = (...wanted) =>
      findShortCutConflicts("self", wanted, shortCuts, printed);
    expect(find({ baseKey: "&" })).to.deep.equal([
      { actionIdentifier: "pointer", remaining: [] },
    ]);
    expect(find({ baseKey: "Delete" })).to.deep.equal([
      { actionIdentifier: "delete", remaining: [{ baseKey: "Backspace" }] },
    ]);
    expect(find({ baseKey: "6" })).to.deep.equal([]);
    expect(find({ baseKey: "6", commandKey: true })).to.have.length(1);
  });

  it("shows a key that works with any modifiers once", () => {
    const space = [];
    for (let i = 0; i < 16; i++) {
      space.push({
        baseKey: "Space",
        altKey: !!(i & 1),
        shiftKey: !!(i & 2),
        metaKey: !!(i & 4),
        ctrlKey: !!(i & 8),
      });
    }
    expect(groupShortCuts(space)).to.deep.equal([space]);
    const two = [{ baseKey: "Delete" }, { baseKey: "Delete", altKey: true }];
    expect(groupShortCuts(two)).to.deep.equal([[two[0]], [two[1]]]);
    expect(groupShortCuts([])).to.deep.equal([]);
  });

  it("searches names, topics and keys", () => {
    const item = { title: "Knife Tool", topic: "Tools", shortCutLabels: ["3"] };
    expect(matchesShortCutSearch("", item)).to.equal(true);
    expect(matchesShortCutSearch("tool knife", item)).to.equal(true);
    expect(matchesShortCutSearch("3", item)).to.equal(true);
    expect(matchesShortCutSearch("k", item)).to.equal(true);
    expect(matchesShortCutSearch("n", item)).to.equal(false);
    expect(matchesShortCutSearch("pen", item)).to.equal(false);
  });
});
