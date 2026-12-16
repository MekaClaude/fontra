import { assert } from "chai";
import {
  AUTO_FEATURE_MARKER,
  applyAutoFeatures,
  extractAutoFeatures,
  generateAutoFeatures,
} from "../src/auto-features.js";

describe("auto-features", () => {
  it("generates features from suffixes", () => {
    const glyphMap = {
      "a": [0x61],
      "a.sc": [],
      "A": [0x41],
      "A.sc": [],
      "one": [0x31],
      "one.osf": [],
      "one.tf": [],
      "one.pnum": [],
      "one.numr": [],
      "one.dnom": [],
      "one.sups": [],
      "one.subs": [],
      "one.ordn": [],
      "comma": [0x2c],
      "comma.case": [],
      "a.ss01": [],
      "a.salt": [],
      "f": [0x66],
      "i": [0x69],
      "f_i": [],
      "f_f_i": [],
      "f_i.dlig": [],
      "x.sc": [],
      "a.unknown": [],
      "_part.o": [],
    };
    const text = generateAutoFeatures(glyphMap);
    assert.equal(
      text,
      `feature liga {
    sub f f i by f_f_i;
    sub f i by f_i;
} liga;

feature dlig {
    sub f i by f_i.dlig;
} dlig;

feature smcp {
    sub a by a.sc;
} smcp;

feature c2sc {
    sub A by A.sc;
} c2sc;

feature onum {
    sub one by one.osf;
} onum;

feature tnum {
    sub one by one.tf;
} tnum;

feature pnum {
    sub one by one.pnum;
} pnum;

feature numr {
    sub one by one.numr;
} numr;

feature dnom {
    sub one by one.dnom;
} dnom;

feature sups {
    sub one by one.sups;
} sups;

feature subs {
    sub one by one.subs;
} subs;

feature ordn {
    sub one by one.ordn;
} ordn;

feature case {
    sub comma by comma.case;
} case;

feature salt {
    sub a by a.salt;
} salt;

feature ss01 {
    sub a by a.ss01;
} ss01;
`
    );
  });

  it("returns an empty string without suffix glyphs", () => {
    assert.equal(generateAutoFeatures({ a: [0x61], b: [0x62] }), "");
  });

  it("appends below the marker and preserves code above", () => {
    const existing = "feature calt {\n    sub a by b;\n} calt;";
    const generated = "feature smcp {\n    sub a by a.sc;\n} smcp;\n";
    const result = applyAutoFeatures(existing, generated);
    assert.equal(
      result,
      "feature calt {\n    sub a by b;\n} calt;\n\n" +
        AUTO_FEATURE_MARKER +
        "\n\n" +
        generated
    );
    assert.equal(extractAutoFeatures(result), generated.trim());
  });

  it("replaces everything below the marker", () => {
    const existing =
      "feature calt {\n    sub a by b;\n} calt;\n\n" +
      AUTO_FEATURE_MARKER +
      "\n\nfeature smcp {\n    sub old by old.sc;\n} smcp;\n";
    const generated = "feature smcp {\n    sub a by a.sc;\n} smcp;\n";
    assert.equal(
      applyAutoFeatures(existing, generated),
      "feature calt {\n    sub a by b;\n} calt;\n\n" +
        AUTO_FEATURE_MARKER +
        "\n\n" +
        generated
    );
  });

  it("ignores markers inside feature blocks", () => {
    const existing =
      "feature curs {\n    # Automatic Code\n} curs;\n\n" +
      "feature kern {\n    # Automatic Code\n    pos A V -80;\n} kern;\n";
    const generated = "feature smcp {\n    sub a by a.sc;\n} smcp;\n";
    const result = applyAutoFeatures(existing, generated);
    assert.isTrue(result.startsWith(existing));
    assert.equal(result.split("# Automatic Code").length - 1, 2);
    assert.equal(extractAutoFeatures(result), generated.trim());
  });

  it("keeps the text when there is nothing to generate", () => {
    const existing =
      "feature calt {} calt;\n\n" + AUTO_FEATURE_MARKER + "\n\nfeature smcp {} smcp;\n";
    assert.equal(applyAutoFeatures(existing, ""), existing);
    assert.equal(
      applyAutoFeatures("feature calt {} calt;", ""),
      "feature calt {} calt;"
    );
  });

  it("deduplicates alias suffixes", () => {
    const text = generateAutoFeatures({
      "a": [0x61],
      "a.sc": [],
      "a.smcp": [],
      "f": [0x66],
      "i": [0x69],
      "f_i": [],
      "f_i.liga": [],
    });
    assert.equal(text.split("sub a by ").length - 1, 1);
    assert.equal(text.split("sub f i by ").length - 1, 1);
  });

  it("skips glyph names that are not valid in feature code", () => {
    const text = generateAutoFeatures({
      "1": [],
      "1.sc": [],
      "a b": [],
      "a b.sc": [],
      "x": [0x78],
      "x.sc": [],
    });
    assert.isFalse(text.includes("sub 1 "));
    assert.isFalse(text.includes("sub a b "));
    assert.isTrue(text.includes("sub x by x.sc;"));
  });
});
