import { strings as en } from "../../fontra-core/assets/lang/en.js";
import { strings as fr } from "../../fontra-core/assets/lang/fr.js";
import { expect } from "chai";
import { getAllHints, getToolHints, NAMED_KEYS } from "../src/tool-hints.js";
import {
  formatOptionNumber,
  getOptionsSignature,
  getToolOptions,
  parseOptionNumber,
} from "../src/tool-options.js";

describe("tool hints", () => {
  it("has a text for every hint and key", () => {
    const keys = [
      ...getAllHints().map(({ textKey }) => `tool-hints.${textKey}`),
      ...NAMED_KEYS.map((key) => `tool-hints.key.${key}`),
    ];
    for (const strings of [en, fr]) {
      expect(keys.filter((key) => !strings[key])).to.deep.equal([]);
    }
  });

  it("depends on whether a glyph is being edited", () => {
    const tool = { identifier: "knife-tool" };
    const texts = (isEditing) =>
      getToolHints(tool, { isEditing }).map(({ textKey }) => textKey);
    expect(texts(true)).to.include("knife.cut");
    expect(texts(false)).to.deep.equal(["edit-glyph-first"]);
  });

  it("prefers what the tool says itself", () => {
    const tool = {
      identifier: "knife-tool",
      getToolHints: ({ isEditing }) => [{ text: `editing: ${isEditing}` }],
    };
    expect(getToolHints(tool, { isEditing: true })).to.deep.equal([
      { text: "editing: true", keys: [] },
    ]);
  });

  it("has nothing to say about unknown tools", () => {
    expect(getToolHints({ identifier: "some-plugin" })).to.deep.equal([]);
    expect(getToolHints(undefined)).to.deep.equal([]);
  });
});

describe("tool options", () => {
  it("prefers what the tool offers itself", () => {
    const options = [{ type: "button", title: "Go" }];
    const tool = { identifier: "pointer-tool", getToolOptions: () => options };
    expect(getToolOptions(tool)).to.deep.equal(options);
    expect(getToolOptions({ identifier: "some-plugin" })).to.deep.equal([]);
  });

  it("offers contour actions only while a glyph is being edited", () => {
    const options = (isEditing) =>
      getToolOptions({
        identifier: "pointer-tool",
        sceneModel: { selectedGlyph: { isEditing } },
      });
    expect(options(true).length).to.equal(4);
    expect(options(false)).to.deep.equal([]);
  });

  it("changes brush settings", () => {
    const patches = [];
    const tool = {
      identifier: "brush-tool-sculpt",
      settings: { sculptRadius: 50, sculptStrength: 0.5 },
      updateSettings: (patch) => patches.push(patch),
    };
    const [radius, strength] = getToolOptions(tool);
    expect([radius.value, strength.value]).to.deep.equal([50, 0.5]);
    radius.onChange(60);
    expect(patches).to.deep.equal([{ sculptRadius: 60 }]);
  });

  it("only needs new elements when more than the values differ", () => {
    const option = { type: "number", title: "Width", value: 1, min: 0, max: 9 };
    const signature = getOptionsSignature([option]);
    expect(getOptionsSignature([{ ...option, value: 2 }])).to.equal(signature);
    expect(getOptionsSignature([{ ...option, max: 8 }])).to.not.equal(signature);
  });

  it("reads and writes numbers", () => {
    const bounds = { min: 1, max: 200 };
    expect(parseOptionNumber("12,5", bounds)).to.equal(12.5);
    expect(parseOptionNumber("999", bounds)).to.equal(200);
    expect(parseOptionNumber("abc", bounds)).to.equal(null);
    const percent = { min: 0.05, max: 1, percent: true };
    expect(parseOptionNumber("50", percent)).to.equal(0.5);
    expect(formatOptionNumber(0.35, percent)).to.equal("35");
    expect(formatOptionNumber(12.345, bounds)).to.equal("12.3");
  });
});
