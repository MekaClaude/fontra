import { assert } from "chai";
import {
  KERN_PAIR_KIND_EXCEPTION,
  KERN_PAIR_KIND_GLYPH,
  KERN_PAIR_KIND_GROUP,
  KERN_PAIR_KIND_GROUP_GLYPH,
  classifyKerningPair,
  compressKerningData,
  isKerningExceptionPair,
  listGlyphKerningExceptionPairs,
  listKerningPairs,
} from "../src/kerning-utils.js";

function makeController() {
  return {
    kernData: {
      sourceIdentifiers: ["light", "bold"],
      groupsSide1: { A: ["A", "Aacute"], O: ["O"] },
      groupsSide2: { V: ["V", "W"], A: ["A"] },
      values: {},
    },
    leftPairGroupMapping: { A: "A", Aacute: "A", O: "O" },
    rightPairGroupMapping: { V: "V", W: "V", A: "A" },
  };
}

describe("kerning-utils", () => {
  it("classifies pairs", () => {
    const controller = makeController();
    controller.kernData.values = { "@A": { "@V": [-10, -20] } };
    assert.equal(classifyKerningPair(controller, "@A", "@V"), KERN_PAIR_KIND_GROUP);
    assert.equal(
      classifyKerningPair(controller, "@A", "V"),
      KERN_PAIR_KIND_GROUP_GLYPH
    );
    assert.equal(classifyKerningPair(controller, "A", "V"), KERN_PAIR_KIND_EXCEPTION);
    assert.equal(classifyKerningPair(controller, "X", "Y"), KERN_PAIR_KIND_GLYPH);
  });

  it("only treats pairs with an existing group pair as exceptions", () => {
    const controller = makeController();
    controller.kernData.values = {};
    // A and V belong to groups, but there is no group pair to override.
    assert.isFalse(isKerningExceptionPair(controller, "A", "V"));
    controller.kernData.values = { "@A": { V: [-10, null] } };
    // The glyph pair overrides the group-glyph pair.
    assert.isTrue(isKerningExceptionPair(controller, "A", "V"));
    assert.isFalse(isKerningExceptionPair(controller, "O", "A"));
  });

  it("lists the exceptions of a glyph", () => {
    const controller = makeController();
    controller.kernData.values = {
      "@A": { "@V": [-10, null], "W": [-20, null] },
      "A": { V: [-5, null] },
      "X": { Y: [1, null] },
    };
    assert.deepEqual(listGlyphKerningExceptionPairs(controller, "A"), [["A", "V"]]);
    assert.deepEqual(listGlyphKerningExceptionPairs(controller, "V"), [["A", "V"]]);
    assert.deepEqual(listGlyphKerningExceptionPairs(controller, "W"), [["@A", "W"]]);
    assert.deepEqual(listGlyphKerningExceptionPairs(controller, "X"), []);
  });

  it("compresses glyph pairs into a group pair", () => {
    const controller = makeController();
    controller.kernData.values = {
      A: { V: [-10, -20], W: [-10, -20] },
      Aacute: { V: [-10, -20], W: [-10, -20] },
    };
    const result = compressKerningData(
      controller.kernData,
      controller.leftPairGroupMapping,
      controller.rightPairGroupMapping
    );
    assert.equal(result.compressed, 4);
    assert.equal(result.skipped, 0);
    assert.deepEqual(controller.kernData.values, {
      "@A": { "@V": [-10, -20] },
    });
  });

  it("merges compatible pairs with an existing group pair", () => {
    const controller = makeController();
    controller.kernData.values = {
      "@A": { "@V": [-10, null] },
      "A": { V: [null, -25], W: [-10, -25] },
      "Aacute": { V: [null, -25], W: [null, -25] },
    };
    const result = compressKerningData(
      controller.kernData,
      controller.leftPairGroupMapping,
      controller.rightPairGroupMapping
    );
    assert.equal(result.compressed, 4);
    assert.deepEqual(controller.kernData.values, {
      "@A": { "@V": [-10, -25] },
    });
  });

  const unchangedTestData = [
    {
      name: "members without kerning",
      values: { A: { V: [-80, -80] } },
    },
    {
      name: "members with kerning at some sources only",
      values: {
        A: { V: [-80, -80], W: [-80, -80] },
        Aacute: { V: [-80, null], W: [-80, -80] },
      },
    },
    {
      name: "members that use a group-glyph pair",
      values: { "A": { V: [-80, -80] }, "@A": { V: [-20, -20] } },
    },
  ];
  for (const { name, values } of unchangedTestData) {
    it(`doesn't give a value to ${name}`, () => {
      const controller = makeController();
      controller.kernData.values = structuredClone(values);
      const result = compressKerningData(
        controller.kernData,
        controller.leftPairGroupMapping,
        controller.rightPairGroupMapping
      );
      assert.equal(result.compressed, 0);
      assert.deepEqual(controller.kernData.values, values);
    });
  }

  it("keeps an exception while folding the other pairs", () => {
    const controller = makeController();
    controller.kernData.values = {
      A: { V: [-80, -80], W: [-80, -80] },
      Aacute: { V: [-80, -80], W: [-30, -30] },
    };
    const result = compressKerningData(
      controller.kernData,
      controller.leftPairGroupMapping,
      controller.rightPairGroupMapping
    );
    assert.equal(result.compressed, 3);
    assert.equal(result.skipped, 1);
    assert.deepEqual(controller.kernData.values, {
      "@A": { "@V": [-80, -80] },
      "Aacute": { W: [-30, -30] },
    });
  });

  it("leaves conflicting pairs alone", () => {
    const controller = makeController();
    controller.kernData.values = {
      "@A": { "@V": [-10, null] },
      "A": { V: [-20, null] },
    };
    const result = compressKerningData(
      controller.kernData,
      controller.leftPairGroupMapping,
      controller.rightPairGroupMapping
    );
    assert.equal(result.compressed, 0);
    assert.equal(result.skipped, 1);
    assert.deepEqual(controller.kernData.values, {
      "@A": { "@V": [-10, null] },
      "A": { V: [-20, null] },
    });
  });

  it("lists pairs sorted and annotated", () => {
    const controller = makeController();
    controller.kernData.values = {
      "A": { V: [-10, -20] },
      "@A": { "@V": [0, null] },
      "@O": { "@A": [5, null] },
    };
    const pairs = listKerningPairs(controller);
    assert.equal(pairs.length, 3);
    assert.deepEqual(
      pairs.map((pair) => [pair.leftName, pair.rightName, pair.kind]),
      [
        ["@A", "@V", KERN_PAIR_KIND_GROUP],
        ["@O", "@A", KERN_PAIR_KIND_GROUP],
        ["A", "V", KERN_PAIR_KIND_EXCEPTION],
      ]
    );
  });
});
