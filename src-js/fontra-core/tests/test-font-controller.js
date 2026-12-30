import { recordChanges } from "@fontra/core/change-recorder.js";
import { FontController } from "@fontra/core/font-controller.js";
import { FontraBackend } from "@fontra/core/fontra-backend.js";
import { LocalFontEngine } from "@fontra/core/local-font-engine.js";
import { NodePath } from "./node-path.js";

import { expect } from "chai";
import { dirname, join } from "path";
import { fileURLToPath } from "url";

const moduleDirName = dirname(fileURLToPath(import.meta.url));
const mutatorSansPath = join(
  dirname(dirname(dirname(moduleDirName))),
  "test-common",
  "fonts",
  "MutatorSans.fontra"
);

export async function getFontController(path) {
  const backend = new FontraBackend(new NodePath(path));
  await backend.initialize();
  const engine = new LocalFontEngine(backend);
  const fontController = new FontController(engine);
  await fontController.initialize();
  return fontController;
}

describe("FontController tests", async () => {
  it("FontController misc", async () => {
    const expectedWeightAxis = {
      name: "weight",
      label: "weight",
      tag: "wght",
      minValue: 100,
      defaultValue: 100,
      maxValue: 900,
      mapping: [
        [100, 150],
        [900, 850],
      ],
    };

    const fontController = await getFontController(mutatorSansPath);
    expect(fontController.unitsPerEm).to.equal(1000);
    expect(Object.keys(fontController.glyphMap).length).to.equal(55);
    expect(Object.keys(fontController.characterMap).length).to.equal(74);
    expect(fontController.glyphMap["A"]).to.deep.equal([65, 97]);
    expect(fontController.characterMap[65]).to.equal("A");
    expect(fontController.characterMap[97]).to.equal("A");
    expect(fontController.axes.mappings).to.deep.equal([]);
    expect(fontController.axes.axes.length).to.deep.equal(3);
    expect(fontController.axes.axes[0]).to.deep.equal(expectedWeightAxis);
    expect(Object.keys(fontController.sources).length).to.equal(8);
    expect(fontController.sources["light-condensed"].name).to.equal("LightCondensed");
    expect(await fontController.getFontInfo()).to.deep.equal({
      copyright: "License same as MutatorMath. BSD 3-clause. [test-token: C]",
      familyName: "MutatorMathTest",
      licenseDescription: "License same as MutatorMath. BSD 3-clause. [test-token: C]",
      vendorID: "LTTR",
      versionMajor: 1,
      versionMinor: 2,
    });
    expect((await fontController.getFeatures()).text).to.equal("");
    expect(await fontController.getGlyphInfos()).to.deep.equal({});
    expect(await fontController.getShaperFontData()).to.equal(null);

    const kerning = await fontController.getKerning();
    expect(kerning["kern"].sourceIdentifiers).to.deep.equal([
      "light-condensed",
      "bold-condensed",
      "light-wide",
      "bold-wide",
      "light-condensed-italic",
    ]);
    expect(kerning["kern"].groupsSide1).to.deep.equal({
      A: ["A", "Aacute", "Adieresis"],
    });
    expect(kerning["kern"].groupsSide2).to.deep.equal({
      A: ["A", "Aacute", "Adieresis"],
    });
    expect(kerning["kern"].values["@A"]["V"]).to.deep.equal([
      -15,
      null,
      -180,
      null,
      null,
    ]);

    const kerningInstance = (
      await fontController.getKerningController("kern")
    ).instantiate({ weight: 400 });
    expect(kerningInstance.getGlyphPairValue("A", "V")).to.equal(-27.5);

    const source = fontController.fontSourcesInstancer.instantiate({ weight: 850 });
    expect(source.name).to.equal("BoldCondensed");
  });

  it("getGlyphInstance neutral", async () => {
    const fontController = await getFontController(mutatorSansPath);
    const glyphController = await fontController.getGlyphInstance("A", {});
    // expect(Object.keys(glyphController.glyphMap).length).to.equal(11);
    expect(glyphController.instance.xAdvance).to.equal(396);
    expect(glyphController.instance.path.coordinates.length).to.equal(32);
  });

  it("getGlyphInstance interpolation", async () => {
    const fontController = await getFontController(mutatorSansPath);
    const glyphController = await fontController.getGlyphInstance("A", { weight: 500 });
    expect(glyphController.instance.xAdvance).to.equal(568);
    expect(glyphController.instance.path.coordinates.length).to.equal(32);
  });

  async function editAdvance(fontController, xAdvance) {
    const varGlyph = await fontController.getGlyph("A");
    const changes = recordChanges(varGlyph.glyph, (glyph) => {
      glyph.layers["light-condensed"].glyph.xAdvance = xAdvance;
    });
    const editContext = await fontController.getGlyphEditContext("A", ["glyphs", "A"]);
    return editContext.editFinal(
      changes.change,
      changes.rollbackChange,
      { label: `set ${xAdvance}` },
      true
    );
  }

  async function getAdvance(fontController) {
    const varGlyph = await fontController.getGlyph("A");
    return varGlyph.glyph.layers["light-condensed"].glyph.xAdvance;
  }

  it("undo while an edit is still being saved", async () => {
    const fontController = await getFontController(mutatorSansPath);
    fontController.readOnly = false;
    const originalAdvance = await getAdvance(fontController);

    // Replace the engine method, so nothing gets written, and saving takes "forever"
    const pendingSaves = [];
    const savedChanges = [];
    fontController.font.editFinal = (change) => {
      savedChanges.push(change);
      return new Promise((resolve) => pendingSaves.push(resolve));
    };

    const edits = [editAdvance(fontController, 501)];
    await new Promise((resolve) => setTimeout(resolve, 0));
    edits.push(editAdvance(fontController, 502));
    await new Promise((resolve) => setTimeout(resolve, 0));

    expect(await getAdvance(fontController)).to.equal(502);
    expect(savedChanges.length).to.equal(2);
    expect(fontController.getUndoRedoInfo("A", false)?.label).to.equal("set 502");

    for (const [isRedo, expectedAdvance] of [
      [false, 501],
      [false, originalAdvance],
      [true, 501],
      [true, 502],
    ]) {
      edits.push(fontController.undoRedoGlyph("A", isRedo));
      await new Promise((resolve) => setTimeout(resolve, 0));
      expect(await getAdvance(fontController)).to.equal(expectedAdvance);
    }

    pendingSaves.forEach((resolve) => resolve());
    await Promise.all(edits);
    expect(await getAdvance(fontController)).to.equal(502);
    expect(fontController.undoStacks["A"].undoStack.length).to.equal(2);
    expect(fontController.undoStacks["A"].redoStack.length).to.equal(0);
  });

  it("an empty glyph edit is not saved and keeps the undo and redo stacks", async () => {
    const fontController = await getFontController(mutatorSansPath);
    fontController.readOnly = false;
    let numSaves = 0;
    fontController.font.editFinal = async () => {
      numSaves++;
    };

    await editAdvance(fontController, 501);
    await editAdvance(fontController, 502);
    await fontController.undoRedoGlyph("A", false);
    expect(numSaves).to.equal(3);

    const editEvents = [];
    fontController.addEditListener((event) => editEvents.push(event));
    const editContext = await fontController.getGlyphEditContext("A", ["glyphs", "A"]);
    await editContext.editFinal({}, {}, { label: "nothing" }, true);

    expect(numSaves).to.equal(3);
    expect(editEvents).to.deep.equal(["editBegin", "editEnd"]);
    expect(fontController.getUndoRedoInfo("A", false)?.label).to.equal("set 501");
    expect(fontController.getUndoRedoInfo("A", true)?.label).to.equal("set 502");
  });

  it("custom data items", async () => {
    const fontController = await getFontController(mutatorSansPath);
    expect(fontController.canStoreCustomData).to.equal(false);
    fontController.readOnly = false;
    fontController.backendInfo = { features: { "custom-data": true } };
    expect(fontController.canStoreCustomData).to.equal(true);
    const posted = [];
    const engine = fontController.font;
    fontController.font = {
      editFinal: async (change, rollbackChange) =>
        posted.push([change, rollbackChange]),
      getGlyph: (glyphName) => engine.getGlyph(glyphName),
    };
    const { customData } = fontController;

    expect(await fontController.editCustomDataItem("test.key", () => {})).to.equal(
      false
    );
    expect(posted).to.deep.equal([]);

    await fontController.editCustomDataItem("test.key", (data) => {
      data.a = 1;
    });
    expect(customData["test.key"]).to.deep.equal({ a: 1 });
    await fontController.editCustomDataItem("test.key", (data) => {
      data.b = 2;
    });
    expect(posted.at(-1)[0]).to.deep.equal({
      p: ["customData", "test.key"],
      f: "=",
      a: ["b", 2],
    });
    await fontController.editCustomDataItem("test.key", () => ({ c: 3 }));
    expect(customData["test.key"]).to.deep.equal({ c: 3 });
    await fontController.editCustomDataItem("test.key", () => ({}));
    expect("test.key" in customData).to.equal(false);
    expect(posted.at(-1)[0]).to.deep.equal({
      p: ["customData"],
      f: "d",
      a: ["test.key"],
    });
    expect(posted.at(-1)[1]).to.deep.equal({
      p: ["customData"],
      f: "=",
      a: ["test.key", { c: 3 }],
    });

    await fontController.editGlyphCustomDataItem("A", "test.key", () => ({ d: 4 }));
    expect(posted.at(-1)[0]).to.deep.equal({
      p: ["glyphs", "A", "customData"],
      f: "=",
      a: ["test.key", { d: 4 }],
    });
    const { glyph } = await fontController.getGlyph("A");
    expect(glyph.customData["test.key"]).to.deep.equal({ d: 4 });
    expect(fontController.getUndoRedoInfo("A", true)).to.equal(undefined);
  });
});
