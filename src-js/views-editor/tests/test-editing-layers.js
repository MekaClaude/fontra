import { expect } from "chai";
import { recordChanges } from "@fontra/core/change-recorder.js";
import { VarPackedPath } from "@fontra/core/var-path.js";

import { getEditingLayerGlyphs, getEditingLayerNames } from "../src/editing-layers.js";

function setup(editingLayers, canEdit = true) {
  const layers = {
    light: { glyph: { path: new VarPackedPath() } },
    bold: { glyph: { path: new VarPackedPath() } },
  };
  const glyphController = { layerName: "light", canEdit, instance: layers.light.glyph };
  const names = getEditingLayerNames(editingLayers, glyphController);
  return {
    layers,
    names,
    getGlyphs: (layers) => getEditingLayerGlyphs(layers, names, glyphController),
  };
}

describe("Editing layers", () => {
  // The list of layers can be empty, for example after the font was reloaded
  for (const [name, editingLayers, expected] of [
    ["one layer", { bold: "{}" }, ["bold"]],
    ["the layer on the canvas comes first", { bold: "", light: "" }, ["light", "bold"]],
    ["empty list", {}, ["light"]],
    ["only a layer that is gone", { gone: "{}" }, ["light"]],
  ]) {
    it(`records edits: ${name}`, () => {
      const { layers, getGlyphs } = setup(editingLayers);
      const newPath = VarPackedPath.fromUnpackedContours([
        { isClosed: true, points: [{ x: 0, y: 0 }] },
      ]);
      const changes = recordChanges({ layers }, (glyph) => {
        const layerGlyphs = getGlyphs(glyph.layers);
        expect(Object.keys(layerGlyphs)).to.deep.equal(expected);
        for (const layerGlyph of Object.values(layerGlyphs)) {
          layerGlyph.path.appendPath(newPath);
        }
      });
      expect(changes.hasChange).to.equal(true);
      for (const [layerName, layer] of Object.entries(layers)) {
        expect(layer.glyph.path.numContours).to.equal(
          expected.includes(layerName) ? 1 : 0
        );
      }
    });
  }

  it("has no layers where the glyph can't be edited", () => {
    const { layers, names, getGlyphs } = setup({}, false);
    expect(names).to.deep.equal([]);
    expect(getGlyphs(layers)).to.deep.equal({});
  });
});
